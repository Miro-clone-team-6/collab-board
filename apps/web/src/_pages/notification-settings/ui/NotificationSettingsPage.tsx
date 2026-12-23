import { Breadcrumb } from "@packages/ui/components";
import Link from "next/link";
import { Navbar } from "@/widgets/navbar";
import { MobileSidebar, Sidebar } from "@/widgets/sidebar";
import { BREADCRUMB_ITEMS } from "../model/constants/breadcrumb-items";
import { NotificationPreferencesForm } from "./NotificationPreferencesForm";
import { NotificationSettingsHeader } from "./NotificationSettingsHeader";
import { NotificationSettingsNav } from "./NotificationSettingsNav";

export function NotificationSettingsPage() {
  return (
    <div className="flex min-h-screen text-foreground">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar menu={<MobileSidebar />} />
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 sm:p-6">
          <NotificationSettingsNav />
          <div className="flex flex-col gap-1">
            <Breadcrumb
              items={BREADCRUMB_ITEMS}
              renderLink={({ href, ...props }) => <Link {...props} href={href} />}
              className="text-[10px] font-semibold tracking-wider uppercase"
            />
            <NotificationSettingsHeader />
          </div>
          <NotificationPreferencesForm />
        </main>
      </div>
    </div>
  );
}
