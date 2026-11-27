import { redirect } from "next/navigation";

// The hotel workspace is mounted by the property layout so module navigation
// does not recreate the sidebar, access gate, or authenticated session.
export default async function PropertyPage({ params }: { params: Promise<{ id: string; slug?: string[] }> }) {
  const { id, slug } = await params;
  if (slug?.[0] === "reservation" && slug[1] === "guest-profile") {
    redirect("/properties/" + encodeURIComponent(id) + "/reservation/bookings");
  }
  if (slug?.[0] === "rooms-rates" && slug[1] === "rate-hunter") {
    redirect("/properties/" + encodeURIComponent(id) + "/rooms-rates/rates");
  }
  if (slug?.join("/") === "settings/employee") {
    redirect(`/properties/${encodeURIComponent(id)}/settings/users`);
  }
  return null;
}
