import { AvailabilityStatus, UserRole } from '../common/enums';

export const SEED_PASSWORD = 'Password123!';

export const SEED_USERS = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'customer1@example.com',
    name: 'Casey Customer',
    role: UserRole.CUSTOMER,
  },
  {
    id: '11111111-1111-4111-8111-111111111112',
    email: 'customer2@example.com',
    name: 'Riley Requester',
    role: UserRole.CUSTOMER,
  },
  {
    id: '22222222-2222-4222-8222-222222222221',
    email: 'provider1@example.com',
    name: 'Pat Provider',
    role: UserRole.SERVICE_PROVIDER,
    availability: AvailabilityStatus.AVAILABLE,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    email: 'provider2@example.com',
    name: 'Alex Assigned',
    role: UserRole.SERVICE_PROVIDER,
    availability: AvailabilityStatus.AVAILABLE,
  },
  {
    id: '22222222-2222-4222-8222-222222222223',
    email: 'provider3@example.com',
    name: 'Uma Unavailable',
    role: UserRole.SERVICE_PROVIDER,
    availability: AvailabilityStatus.UNAVAILABLE,
  },
] as const;
