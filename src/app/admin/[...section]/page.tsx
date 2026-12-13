import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { adminSections, can, getAdmin, type AdminSection } from "@/lib/admin-auth";
import { adminData } from "@/lib/admin-store";
import { AdminConsole, AdminLogout, adminLabels } from "@/components/admin-console";

type Props = { params: Promise<{ section: string[] }>; searchParams: Promise<{ ref?: string; slug?: string }> };
export default async function Page({ params, searchParams }: Props) {
  const pieces = (await params).section;
  const section = pieces[0] as AdminSection;
  const creating = pieces[1] === "new" && section === "products";
  if (!adminSections.includes(section) || (pieces.length !== 1 && !(pieces.length === 2 && creating))) notFound();
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  if (!can(admin.role, section)) return <div className="admin-wrap"><h1>Access restricted</h1><Link className="text-link" href="/admin/dashboard">Return to dashboard</Link></div>;
  const data = await adminData(section);
  const selection = await searchParams;
  return <div className="admin-wrap">
    <div className="admin-header"><div><div className="eyebrow">THUHILI · STORE ADMINISTRATION</div><h1>{creating ? "New Product" : adminLabels[section]}</h1></div><AdminLogout /></div>
    <nav className="admin-nav" aria-label="Administration">{adminSections.filter(item => can(admin.role, item)).map(item => <Link key={item} href={`/admin/${item}`} className={section === item ? "text-link" : ""}>{adminLabels[item]}</Link>)}</nav>
    <AdminConsole section={section} source={data} creating={creating} selection={selection.ref ?? selection.slug} readOnly={section === "orders" && admin.role === "support"} />
  </div>;
}
