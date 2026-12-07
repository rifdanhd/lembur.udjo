import type { Metadata } from "next";
import { catalogCategories } from "@/lib/ticketing/portal-data";
import { portalCatalog } from "@/lib/ticketing/portal-catalog";
import { bookingOrigin } from "@/lib/ticketing/booking-origin";
import { OrderTicketFlow } from "@/components/ticketing/OrderTicketFlow";

export const metadata: Metadata = {
  title: "Pesan Tiket",
  alternates: { canonical: `${bookingOrigin()}/order-tickets` },
};

export default async function OrderTicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const catalog = await portalCatalog();
  const categories = catalogCategories(catalog);

  return (
    <OrderTicketFlow
      catalog={catalog}
      categories={categories}
      initialCategorySlug={tab}
    />
  );
}
