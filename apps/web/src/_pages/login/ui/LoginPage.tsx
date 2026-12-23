import { LoginForm, RedirectIfAuthenticated } from "@/features/auth";

export function LoginPage() {
  return (
    <RedirectIfAuthenticated>
      <LoginForm />
    </RedirectIfAuthenticated>
  );
}
