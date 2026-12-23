import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const recipe = cva(
  "inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-2.5 rounded-md text-center font-semibold outline-none transition-[background-color,border-color,color,scale] duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[.98] disabled:pointer-events-none disabled:opacity-60 aria-disabled:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground hover:bg-sodium-bright",
        outline: "border border-foreground/30 bg-background/40 text-foreground hover:border-foreground/60 hover:bg-background/70",
        ink: "bg-ink text-foreground hover:bg-surface",
        ghost: "text-foreground hover:bg-foreground/8",
      },
      size: { sm: "h-11 px-4 text-sm sm:h-10", md: "min-h-12 px-5 py-2 text-base", icon: "size-11" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

/** Class names shared by links and buttons. Anything in `className` wins over the recipe. */
export const button = ({ className, ...variants }: VariantProps<typeof recipe> & { className?: string } = {}) => cn(recipe(variants), className);
