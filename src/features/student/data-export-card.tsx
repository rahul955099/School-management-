import { toast } from "sonner";
import { Download, EyeOff } from "lucide-react";
import { Card, CardContent, CardHeaderRow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useUser } from "@/store/auth-store";
import { downloadTextFile } from "@/lib/export";

/**
 * "Your data" export for students, shown on the Profile tab since the Privacy tab was removed from
 * the Student Portal. Same export as before, without the privacy preferences that no longer exist there.
 */
export function StudentDataExportCard() {
  const user = useUser();
  if (!user) return null;
  return (
    <Card className="mt-6">
      <CardHeaderRow title="Your data" description="Download a copy of your account information." />
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">The export includes your profile and role. Academic records are issued by the school office on request.</p>
        <Button
          variant="outline"
          onClick={() => {
            const data = { profile: { name: user.name, email: user.email, phone: user.phone, role: user.role }, exportedAt: new Date().toISOString(), note: "Development sample data" };
            downloadTextFile(`sms-my-data-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), "application/json");
            toast.success("Your data export has been downloaded");
          }}
        >
          <Download /> Download my data (JSON)
        </Button>
        <p className="flex items-start gap-2 rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
          <EyeOff className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>School Management System never shares your personal information with other families or schools.</span>
        </p>
      </CardContent>
    </Card>
  );
}
