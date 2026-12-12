import { Box, Boxes, DoorOpen, Globe, Link2, Package, PackageCheck, Plane, PlaneTakeoff, Ship, Truck, type LucideIcon } from 'lucide-react';

const icons: Record<string, LucideIcon> = {
  international_shipment: Globe, air_freight: Plane, sea_freight: Ship, road_delivery: Truck, gcc_road_delivery: Truck,
  door_to_door: DoorOpen, airport_to_airport: PlaneTakeoff, packing_bubble_wrap: Package, wooden_box_packing: Box,
  box_sizes_service: Boxes, strapping: Link2, delivery_pickup: PackageCheck,
};
export function ServiceIcon({ code, className }: { code: string; className?: string }) {
  const Icon = icons[code] ?? Package;
  return <Icon className={className} aria-hidden />;
}
