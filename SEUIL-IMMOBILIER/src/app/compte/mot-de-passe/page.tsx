import { UpdatePasswordForm } from "@/components/auth/forms";

export default function PasswordPage() {
  return (
    <section className="max-w-md">
      <h2 className="text-lg font-medium">Changer de mot de passe</h2>
      <p className="mt-1 text-sm text-stone">Choisissez un mot de passe unique, que vous n&apos;utilisez sur aucun autre site.</p>
      <div className="mt-6">
        <UpdatePasswordForm />
      </div>
    </section>
  );
}
