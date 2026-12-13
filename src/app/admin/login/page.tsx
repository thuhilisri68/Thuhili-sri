import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/admin-auth";
import { AdminLogin } from "@/components/admin-console";
export default async function LoginPage() {
  if (await getAdmin()) redirect("/admin/dashboard");
  return <AdminLogin />;
}
