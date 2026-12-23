import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UserRole } from '../common/enums';
import { ProviderProfile } from './provider-profile.entity';
import { ServiceRequest } from './service-request.entity';

@Entity({ name: 'users' })
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 255 })
  passwordHash: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'enum', enum: UserRole, enumName: 'user_role' })
  role: UserRole;

  @OneToOne(() => ProviderProfile, (profile) => profile.user)
  providerProfile?: ProviderProfile;

  @OneToMany(() => ServiceRequest, (request) => request.customer)
  customerRequests?: ServiceRequest[];

  @OneToMany(() => ServiceRequest, (request) => request.assignedProvider)
  assignedRequests?: ServiceRequest[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
