import { RequestStatus } from '../common/enums';

export type ServiceRequestRow = {
  id: string;
  customer_id: string;
  pickup_lat: string | number;
  pickup_lng: string | number;
  destination_lat: string | number;
  destination_lng: string | number;
  assigned_provider_id: string | null;
  status: RequestStatus;
  created_at: Date;
  updated_at: Date;
};

export type ServiceRequestResponse = {
  id: string;
  customerId: string;
  pickupLat: number;
  pickupLng: number;
  destinationLat: number;
  destinationLng: number;
  assignedProviderId: string | null;
  status: RequestStatus;
  createdAt: Date;
  updatedAt: Date;
};

export function returningRows<T>(result: unknown): T[] {
  if (!Array.isArray(result)) {
    return [];
  }

  // TypeORM + pg returns UPDATE/DELETE ... RETURNING as [rows, rowCount].
  if (
    result.length === 2 &&
    Array.isArray(result[0]) &&
    typeof result[1] === 'number'
  ) {
    return result[0] as T[];
  }

  return result as T[];
}

export function mapServiceRequest(row: ServiceRequestRow): ServiceRequestResponse {
  return {
    id: row.id,
    customerId: row.customer_id,
    pickupLat: Number(row.pickup_lat),
    pickupLng: Number(row.pickup_lng),
    destinationLat: Number(row.destination_lat),
    destinationLng: Number(row.destination_lng),
    assignedProviderId: row.assigned_provider_id,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapServiceRequestEntity(entity: {
  id: string;
  customerId: string;
  pickupLat: number;
  pickupLng: number;
  destinationLat: number;
  destinationLng: number;
  assignedProviderId: string | null;
  status: RequestStatus;
  createdAt: Date;
  updatedAt: Date;
}): ServiceRequestResponse {
  return {
    id: entity.id,
    customerId: entity.customerId,
    pickupLat: Number(entity.pickupLat),
    pickupLng: Number(entity.pickupLng),
    destinationLat: Number(entity.destinationLat),
    destinationLng: Number(entity.destinationLng),
    assignedProviderId: entity.assignedProviderId,
    status: entity.status,
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
  };
}
