import { Navbar } from "@/widgets/navbar";
import { ProfileSettings } from "@/widgets/profile-settings";
import { MobileSidebar, Sidebar } from "@/widgets/sidebar";

export function SettingsPage() {
  return (
    <div className="flex min-h-screen bg-canvas-bg text-foreground">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar menu={<MobileSidebar />} />
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col p-4 sm:p-6">
          <ProfileSettings />
        </main>
      </div>
    </div>
  );
}
