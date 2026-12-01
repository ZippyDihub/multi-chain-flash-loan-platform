export function AuthHeader({ title, description }: { title: string; description: React.ReactNode }) {
  return (
    <div className="mb-7">
      <h1 className="text-[26px] font-normal tracking-[-0.035em] text-foreground">{title}</h1>
      <p className="mt-1.5 text-sm text-muted">{description}</p>
    </div>
  );
}
