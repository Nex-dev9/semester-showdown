import { Tabs } from "@/components/tabs";
export default function TabLayout({ children }: { children: React.ReactNode }) {
  return <><main className="page">{children}</main><Tabs /></>;
}
