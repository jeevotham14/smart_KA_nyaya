import { forwardRef } from 'react';

const GlassCard = forwardRef(function GlassCard(
  { children, className = '', hover = true, padding = true, ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      className={`rounded-xl border border-line bg-white ${
        hover ? 'transition-colors hover:border-line-strong' : ''
      } ${padding ? 'p-6' : ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
});

export default GlassCard;
