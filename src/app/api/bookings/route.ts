import { NextRequest, NextResponse } from "next/server";
import { getServiceClient, optionalAgent, clientHash } from "@/lib/api-auth";
import { bookingErrorMessage } from "@/lib/booking-errors";
import { normalizePhone } from "@/lib/phone";
import { demoCreateBooking } from "@/lib/demo";

const UUID = /^[0-9a-f-]{36}$/i;

// Création d'une réservation. Le prix n'est JAMAIS reçu du navigateur :
// la base le calcule (tarif officiel du tronçon + supplément premium) et
// vérifie que les sièges sont bien bloqués par ce client.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body || !UUID.test(String(body.tripId)) || !Array.isArray(body.passengers)) {
    return NextResponse.json({ success: false, message: "Demande invalide." }, { status: 400 });
  }

  const supabase = getServiceClient();

  // Téléphones : format unique +242XXXXXXXXX, numéros invalides refusés
  const customerPhone = normalizePhone(body.customerPhone);
  const phoneSender = normalizePhone(body.phoneSender);
  if (!customerPhone || !phoneSender) {
    return NextResponse.json({ success: false, code: "TELEPHONE_INVALIDE", message: "Numéro de téléphone invalide (+242 05 ou 06)." }, { status: 400 });
  }
  const rawPassengers = body.passengers.slice(0, 10);
  if (rawPassengers.some((p: any) => p?.phone && !normalizePhone(p.phone))) {
    return NextResponse.json({ success: false, code: "TELEPHONE_INVALIDE", message: "Un numéro de passager est invalide." }, { status: 400 });
  }
  const passengers = rawPassengers.map((p: any) => ({
    full_name: String(p?.fullName ?? "").slice(0, 120),
    phone: p?.phone ? normalizePhone(p.phone) : "",
    seat: String(p?.seat ?? "").slice(0, 4),
  }));

  if (!supabase) {
    // Site non relié à la base : billet de démonstration, rien n'est enregistré
    const demo = demoCreateBooking({
      tripId: String(body.tripId), from: String(body.from ?? ""), to: String(body.to ?? ""),
      fromTerminal: body.fromTerminal ? String(body.fromTerminal) : null, toTerminal: body.toTerminal ? String(body.toTerminal) : null,
      passengers: passengers.map((p: { full_name: string; seat: string }) => ({ full_name: p.full_name, seat: p.seat })),
    });
    if (!demo.ok) return NextResponse.json({ success: false, code: demo.error, message: bookingErrorMessage(demo.error) }, { status: 409 });
    return NextResponse.json({ success: true, reference: demo.reference, accessKey: demo.accessKey, totalPrice: demo.totalPrice, unitPrice: demo.unitPrice, premiumSeats: demo.premiumSeats, agencyName: demo.agencyName, isDemo: true, expiresMinutes: 30 });
  }

  // Comptes Mobile Money de démonstration : uniquement pour un administrateur connecté
  const staff = await optionalAgent(req);
  const allowDemo = staff?.role === "admin";

  const { data, error } = await supabase.rpc("nzk_create_booking", {
    p_trip: body.tripId,
    p_from: String(body.from ?? ""),
    p_to: String(body.to ?? ""),
    p_from_terminal: body.fromTerminal ? String(body.fromTerminal) : null,
    p_to_terminal: body.toTerminal ? String(body.toTerminal) : null,
    p_token: String(body.token ?? ""),
    p_passengers: passengers,
    p_customer_phone: customerPhone,
    p_customer_email: body.customerEmail ? String(body.customerEmail).slice(0, 200) : null,
    p_method: String(body.method ?? ""),
    p_transaction_code: String(body.transactionCode ?? "").slice(0, 60),
    p_phone_sender: phoneSender,
    p_allow_demo: allowDemo,
    p_client: staff ? null : clientHash(req),
  });

  if (error) {
    console.error("nzk_create_booking:", error);
    return NextResponse.json({ success: false, message: "Erreur lors de l'enregistrement." }, { status: 500 });
  }
  if (!data?.ok) {
    return NextResponse.json({ success: false, code: data?.error, message: bookingErrorMessage(data?.error) }, { status: 409 });
  }

  return NextResponse.json({
    success: true,
    reference: data.reference,
    accessKey: data.access_key,
    totalPrice: data.total_price,
    unitPrice: data.unit_price,
    premiumSeats: data.premium_seats,
    agencyName: data.agency_name,
    isDemo: !!data.is_demo,
    expiresMinutes: data.expires_minutes ?? 30,
  });
}
