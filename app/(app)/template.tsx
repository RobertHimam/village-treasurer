/** Re-mounts on navigation so each page plays the short enter transition. */
export default function AppTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="page-enter">{children}</div>;
}
