import { readLocalStorageValue } from "@/app/components/hooks/use-local-storage-state";
import { initialProperty } from "@/app/components/modules/settings/property/property-page";
import { blankPropertyDetails, normalizePropertyDetails } from "./property-defaults";

export const propertyDetailsStorageKey = (propertyId: string) => `staypilot:${propertyId}:property:details`;

export function readPropertyDetails(propertyId: string) {
  if (propertyId !== "demo") {
    const fallback = blankPropertyDetails();
    return normalizePropertyDetails(readLocalStorageValue(propertyDetailsStorageKey(propertyId), fallback), fallback);
  }
  const legacy = normalizePropertyDetails(readLocalStorageValue("staypilot.property.details", initialProperty), initialProperty);
  return normalizePropertyDetails(readLocalStorageValue(propertyDetailsStorageKey(propertyId), legacy), legacy);
}

export function readPropertyHomeCurrency(propertyId: string) {
  return readPropertyDetails(propertyId).homeCurrency || initialProperty.homeCurrency;
}
