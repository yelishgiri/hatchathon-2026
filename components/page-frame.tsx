import { SiteHeader } from "@/components/site-header";

export function PageFrame({
  title,
  heading,
  description,
  action,
  children,
}: {
  title: string;
  heading?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <SiteHeader title={title} />
      <div className="@container/main flex flex-1 flex-col">
        <div className="flex flex-col gap-4 py-4 md:gap-6 md:py-6">
          {(heading || action) && (
            <div className="flex flex-wrap items-start justify-between gap-4 px-4 lg:px-6">
              <div>
                {heading && <h2 className="font-title text-[28px] leading-tight">{heading}</h2>}
                {description && (
                  <p className="text-muted-foreground mt-2 text-[15px]">{description}</p>
                )}
              </div>
              {action}
            </div>
          )}
          {children}
        </div>
      </div>
    </>
  );
}
