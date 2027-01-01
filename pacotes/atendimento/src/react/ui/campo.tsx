import type { ReactNode } from "react";

export function Campo({
  rotulo,
  dica,
  erro,
  children,
}: {
  rotulo: string;
  dica?: string;
  erro?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{rotulo}</span>
      {children}
      {erro ? (
        <span className="block text-xs text-destructive">{erro}</span>
      ) : dica ? (
        <span className="block text-xs text-muted-foreground">{dica}</span>
      ) : null}
    </label>
  );
}
