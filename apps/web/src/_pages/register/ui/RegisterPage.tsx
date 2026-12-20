import { RedirectIfAuthenticated, RegisterForm } from "@/features/auth";

export function RegisterPage() {
  return (
    <RedirectIfAuthenticated>
      <RegisterForm />
    </RedirectIfAuthenticated>
  );
}
