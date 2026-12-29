import 'server-only';
import { sql, type Db } from '../db';
import {
  sortRoles,
  type DepartmentJson,
  type HourSetJson,
  type MultiDevice,
  type Role,
  type UserRow
} from './user-model';
import { getAllManagers } from './find-level-manager';

/** Port of common/util/DtoConverter and the UserDto / ManagerUserDto / ManagerDto JSON shapes. */

export interface ManagerDto {
  managerId: number;
  managerName: string | null;
  loginId: string | null;
  level: number | null;
  relationshipType: string | null;
}

export interface ManagerUserDto {
  userId: number;
  userName: string | null;
  loginId: string;
  managers: ManagerDto[];
}

/** employee/dto/UserDto, field order as Jackson wrote it. */
export interface UserDto {
  id: number;
  name: string | null;
  fullName: string | null;
  loginId: string;
  role: Role[];
  email: string | null;
  internal_id: string | null;
  /** String.valueOf(hiredDate): "2026-01-31", or the string "null" when there is none */
  etrDT: string;
  phone: string | null;
  profilePhoto: string | null;
  department: DepartmentJson | null;
  position: string | null;
  jobType: string | null;
  defaultWorkHour: HourSetJson | null;
  managerUserDto: ManagerUserDto | null;
  updatedBy: string | null;
  updatedAd: string | null;
  availableChecking: string | null;
  activeStatus: string;
  multiDevices: MultiDevice | null;
}

/** UserDto without managers (the plain convertToDto of UserService). */
export function toUserDto(user: UserRow): UserDto {
  return {
    id: user.id,
    name: user.name,
    fullName: user.fullName,
    loginId: user.loginId,
    role: sortRoles(user.roles),
    email: user.email,
    internal_id: user.internalId,
    etrDT: String(user.hiredDate),
    phone: user.phone,
    profilePhoto: user.profilePhoto,
    department: user.department,
    position: user.position,
    jobType: user.jobType,
    defaultWorkHour: user.defaultWorkHour,
    managerUserDto: null,
    updatedBy: user.updatedByName,
    updatedAd: user.updatedAt,
    availableChecking: user.availableChecking,
    activeStatus: user.activeStatus,
    multiDevices: user.multiDevices
  };
}

/**
 * convertUserToUserDTO(user, includeManagerHierarchy): with the flag, managerUserDto lists the
 * employee's assigned managers (FindLevelManager.getAllManagers); errors there give null, like Java.
 */
export async function convertUserToUserDTO(
  user: UserRow,
  includeManagerHierarchy = false,
  db: Db = sql
): Promise<UserDto> {
  const dto = toUserDto(user);
  if (includeManagerHierarchy) {
    try {
      dto.managerUserDto = {
        userId: user.id,
        userName: user.name,
        loginId: user.loginId,
        managers: await getAllManagers(user.id, db)
      };
    } catch {
      dto.managerUserDto = null;
    }
  }
  return dto;
}
