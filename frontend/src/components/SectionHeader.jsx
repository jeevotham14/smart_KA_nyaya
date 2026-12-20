export default function SectionHeader({ eyebrow, title, children, align = 'left' }) {
  return (
    <div className={align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}>
      {eyebrow ? (
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-ink-subtle">
          {eyebrow}
        </p>
      ) : null}
      <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-ink md:text-4xl">
        {title}
      </h2>
      {children ? (
        <p className="mt-3 text-base leading-7 text-ink-muted">{children}</p>
      ) : null}
    </div>
  );
}
