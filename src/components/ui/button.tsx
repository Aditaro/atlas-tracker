import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

const button = cva(
  // 44px minimum height on the primary sizes — these get tapped one-handed,
  // often mid-workout.
  "inline-flex items-center justify-center gap-2 rounded-card text-center font-semibold [&>svg]:shrink-0 transition active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-accent text-accent-ink hover:opacity-90",
        surface:
          "bg-surface-2 text-text hover:bg-surface-3",
        ghost: "text-text-secondary hover:bg-surface-2 hover:text-text",
        danger: "bg-critical text-bg hover:opacity-90",
      },
      size: {
        // Looks compact, but the area you can hit is still 44px.
        sm: "relative h-10 px-3 text-sm after:absolute after:inset-x-0 after:-inset-y-0.5 after:content-['']",
        md: "min-h-11 px-4 py-1.5 text-sm",
        lg: "min-h-12 px-5 py-2 text-base",
        icon: "size-11",
      },
    },
    defaultVariants: { variant: "surface", size: "md" },
  },
);

export type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof button>;

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <button className={cn(button({ variant, size }), className)} {...props} />
  );
}

export { button as buttonVariants };
