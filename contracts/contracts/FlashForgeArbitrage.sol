// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

import {IFlashLoanSimpleReceiver, IPool, IPoolAddressesProvider} from "./interfaces/IAaveV3.sol";
import {IUniswapV2Router, IV3SwapRouter} from "./interfaces/IRouters.sol";

/// @title FlashForgeArbitrage
/// @notice Non-custodial two-leg flash-loan arbitrage receiver for Aave V3.
///
/// Flow (single transaction):
///   caller -> executeArbitrage(p)
///     -> Aave Pool.flashLoanSimple(this, p.asset, p.amount, abi.encode(p))
///       -> executeOperation(): swap asset->intermediate (leg1), intermediate->asset (leg2),
///          enforce per-leg minimum outputs and minimum profit, approve repayment
///     <- Pool pulls amount + premium
///   profit is transferred to the caller; the contract keeps no balance.
///
/// Security model:
///   * The caller supplies no funds; the worst case for a caller is a reverted tx (gas cost).
///   * Only owner-allowlisted routers and tokens can be used; swaps are encoded by this contract —
///     there is no arbitrary call, calldata forwarding, or delegatecall.
///   * executeOperation only accepts calls from the immutable Aave Pool, with this contract as
///     initiator, and only for the exact params committed by the in-flight executeArbitrage call.
///   * Approvals are exact and reset to zero after each swap.
///   * The owner can pause and manage allowlists. There is NO owner withdrawal/sweep function.
contract FlashForgeArbitrage is IFlashLoanSimpleReceiver, Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum RouterKind {
        None,
        V2,
        V3
    }

    struct Leg {
        address router;
        /// @dev V3 pool fee tier (hundredths of a bip). Ignored for V2 routers; must be 0 for V2.
        uint24 fee;
        uint256 minAmountOut;
    }

    struct Params {
        address asset;
        uint256 amount;
        address intermediate;
        Leg leg1;
        Leg leg2;
        uint256 minProfit;
        uint256 deadline;
    }

    IPoolAddressesProvider public immutable override ADDRESSES_PROVIDER;
    IPool public immutable override POOL;

    mapping(address router => RouterKind kind) public routerKind;
    mapping(address token => bool approved) public approvedToken;

    // In-flight execution state (zero outside executeArbitrage).
    bytes32 private _pendingParamsHash;
    address private _activeCaller;
    uint256 private _pendingProfit;

    event RouterConfigured(address indexed router, RouterKind kind);
    event TokenConfigured(address indexed token, bool approved);
    event ArbitrageExecuted(
        address indexed caller,
        address indexed asset,
        address indexed intermediate,
        uint256 amount,
        uint256 premium,
        uint256 intermediateReceived,
        uint256 finalAmount,
        uint256 profit
    );

    error ZeroAddress();
    error InvalidAmount();
    error DeadlineExpired();
    error TokenNotApproved(address token);
    error RouterNotApproved(address router);
    error InvalidFee();
    error SameToken();
    error UntrustedCaller();
    error UntrustedInitiator();
    error UnexpectedCallback();
    error CallbackMismatch();
    error InsufficientOutput(uint8 leg, uint256 received, uint256 minimum);
    error InsufficientProfit(uint256 finalAmount, uint256 required);

    constructor(IPoolAddressesProvider provider, address initialOwner) Ownable(initialOwner) {
        if (address(provider) == address(0)) revert ZeroAddress();
        address pool = provider.getPool();
        if (pool == address(0)) revert ZeroAddress();
        ADDRESSES_PROVIDER = provider;
        POOL = IPool(pool);
    }

    // ------------------------------------------------------------------ admin

    function setRouter(address router, RouterKind kind) external onlyOwner {
        if (router == address(0)) revert ZeroAddress();
        routerKind[router] = kind;
        emit RouterConfigured(router, kind);
    }

    function setToken(address token, bool approved) external onlyOwner {
        if (token == address(0)) revert ZeroAddress();
        approvedToken[token] = approved;
        emit TokenConfigured(token, approved);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    // -------------------------------------------------------------- execution

    /// @notice Executes a two-leg flash-loan arbitrage. Reverts unless the final balance covers
    /// repayment + premium + p.minProfit. Profit is sent to msg.sender.
    function executeArbitrage(Params calldata p) external nonReentrant whenNotPaused returns (uint256 profit) {
        _validate(p);

        bytes memory data = abi.encode(p);
        _pendingParamsHash = keccak256(data);
        _activeCaller = msg.sender;

        POOL.flashLoanSimple(address(this), p.asset, p.amount, data, 0);

        profit = _pendingProfit;
        _pendingParamsHash = bytes32(0);
        _activeCaller = address(0);
        _pendingProfit = 0;

        if (profit > 0) IERC20(p.asset).safeTransfer(msg.sender, profit);
    }

    /// @inheritdoc IFlashLoanSimpleReceiver
    function executeOperation(
        address asset,
        uint256 amount,
        uint256 premium,
        address initiator,
        bytes calldata params
    ) external override returns (bool) {
        if (msg.sender != address(POOL)) revert UntrustedCaller();
        if (initiator != address(this)) revert UntrustedInitiator();
        if (_pendingParamsHash == bytes32(0)) revert UnexpectedCallback();
        if (keccak256(params) != _pendingParamsHash) revert CallbackMismatch();

        Params memory p = abi.decode(params, (Params));
        if (asset != p.asset || amount != p.amount) revert CallbackMismatch();

        (uint256 received, uint256 finalAmount) = _executeLegs(p);

        uint256 owed = amount + premium;
        uint256 required = owed + p.minProfit;
        if (finalAmount < required) revert InsufficientProfit(finalAmount, required);

        uint256 profit = finalAmount - owed;
        _pendingProfit = profit;

        // Exact approval for the Pool to pull repayment.
        IERC20(asset).forceApprove(address(POOL), owed);

        emit ArbitrageExecuted(_activeCaller, asset, p.intermediate, amount, premium, received, finalAmount, profit);
        return true;
    }

    // --------------------------------------------------------------- internal

    /// @dev Runs both swaps and enforces per-leg minimum outputs using balance deltas.
    function _executeLegs(Params memory p) private returns (uint256 received, uint256 finalAmount) {
        // Leg 1: asset -> intermediate
        uint256 interBefore = IERC20(p.intermediate).balanceOf(address(this));
        _swap(p.leg1, p.asset, p.intermediate, p.amount);
        received = IERC20(p.intermediate).balanceOf(address(this)) - interBefore;
        if (received < p.leg1.minAmountOut) revert InsufficientOutput(1, received, p.leg1.minAmountOut);

        // Leg 2: intermediate -> asset (all received intermediate tokens)
        uint256 assetBefore = IERC20(p.asset).balanceOf(address(this));
        _swap(p.leg2, p.intermediate, p.asset, received);
        finalAmount = IERC20(p.asset).balanceOf(address(this)) - assetBefore;
        if (finalAmount < p.leg2.minAmountOut) revert InsufficientOutput(2, finalAmount, p.leg2.minAmountOut);
    }

    function _validate(Params calldata p) private view {
        if (block.timestamp > p.deadline) revert DeadlineExpired();
        if (p.amount == 0) revert InvalidAmount();
        if (p.asset == address(0) || p.intermediate == address(0)) revert ZeroAddress();
        if (p.asset == p.intermediate) revert SameToken();
        if (!approvedToken[p.asset]) revert TokenNotApproved(p.asset);
        if (!approvedToken[p.intermediate]) revert TokenNotApproved(p.intermediate);
        _validateLeg(p.leg1);
        _validateLeg(p.leg2);
    }

    function _validateLeg(Leg calldata leg) private view {
        RouterKind kind = routerKind[leg.router];
        if (kind == RouterKind.None) revert RouterNotApproved(leg.router);
        if (kind == RouterKind.V2 && leg.fee != 0) revert InvalidFee();
        if (kind == RouterKind.V3 && leg.fee == 0) revert InvalidFee();
        if (leg.minAmountOut == 0) revert InvalidAmount();
    }

    function _swap(Leg memory leg, address tokenIn, address tokenOut, uint256 amountIn) private {
        RouterKind kind = routerKind[leg.router];
        IERC20(tokenIn).forceApprove(leg.router, amountIn);
        if (kind == RouterKind.V2) {
            address[] memory path = new address[](2);
            path[0] = tokenIn;
            path[1] = tokenOut;
            IUniswapV2Router(leg.router).swapExactTokensForTokens(amountIn, leg.minAmountOut, path, address(this), block.timestamp);
        } else if (kind == RouterKind.V3) {
            IV3SwapRouter(leg.router).exactInputSingle(
                IV3SwapRouter.ExactInputSingleParams({
                    tokenIn: tokenIn,
                    tokenOut: tokenOut,
                    fee: leg.fee,
                    recipient: address(this),
                    amountIn: amountIn,
                    amountOutMinimum: leg.minAmountOut,
                    sqrtPriceLimitX96: 0
                })
            );
        } else {
            revert RouterNotApproved(leg.router);
        }
        // Never leave a residual allowance on an external router.
        IERC20(tokenIn).forceApprove(leg.router, 0);
    }
}
