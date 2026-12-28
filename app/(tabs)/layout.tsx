import { Tabs } from "@/components/tabs";
import { DEMO } from "@/lib/env";
export default function TabLayout({ children }: { children: React.ReactNode }) {
  return <><main className="page">{children}</main><Tabs demoDate={DEMO ? process.env.DEMO_TODAY : undefined} /></>;
}
