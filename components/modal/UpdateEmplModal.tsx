import { listAllUsers } from '@/backend/listsAllUsers';
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  Pagination,
  Spinner
} from '@nextui-org/react';
import React, { useEffect, useState } from 'react';
import type { Key } from '@react-types/shared';
import Image from 'next/image';
import { showToast } from '@/backend/leaveManage';
import { SearchIcon } from 'lucide-react';
import { Input } from '@nextui-org/react';
export interface User {
  id: number;
  name: string;
  profilePhoto: string;
  department: any;
  email: string;
  bizplayId: string;
}

export const UpdateEmplModal = ({
  isOpen,
  setIsOpen,
  selectedManagers,
  onConfirm,
  selectedUser
}: {
  isOpen: boolean;
  setIsOpen: (v: boolean) => void;
  selectedManagers: User[]; // pass full user object
  onConfirm: (managers: User[]) => void;
  selectedUser?: any;
}) => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [latestSelection, setLatestSelection] = useState<User | null>(null);
  const [rowsPerPage] = useState(6);
  const role = 'MANAGER_ADMIN';
  const [searchQuery, setSearchQuery] = useState('');
  const closeModal = () => {
    setIsOpen(false);
    setSearchQuery('');
    setLatestSelection(null);
    setCurrentPage(1);
    setUsers([]);
    setLoading(true);
  };

  const handleConfirm = () => {
    if (latestSelection) {
      // Add selected manager to the accumulated list in parent
      const exists = selectedManagers.find(
        (u) => u.bizplayId === latestSelection.bizplayId
      );
      const newList = exists
        ? [...selectedManagers]
        : [...selectedManagers, latestSelection];
      onConfirm(newList);
    } else {
      onConfirm([...selectedManagers]);
    }
    closeModal();
  };

  useEffect(() => {
    if (!isOpen) return;

    setLoading(true);
    listAllUsers(role)
      .then((res) => {
        setUsers(res.data.payload);

        // Pre-select the first manager if any
        if (selectedUser?.managerUserDto?.managers) {
          const firstManager = res.data.payload.find(
            (u: User) =>
              u.bizplayId === selectedUser.managerUserDto.managers[0]?.bizplayId
          );
          if (firstManager) setLatestSelection(firstManager);
        } else {
          setLatestSelection(null);
        }

        setLoading(false);
      })
      .catch((err) => {
        showToast(`Error fetching users: ${err}`);
        setLoading(false);
      });
  }, [isOpen, selectedUser]);

  const filteredUsers = users.filter((user) =>
    user.name.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const indexOfLastUser = currentPage * rowsPerPage;
  const indexOfFirstUser = indexOfLastUser - rowsPerPage;
  const currentUsers = filteredUsers.slice(indexOfFirstUser, indexOfLastUser);

  return (
    <Modal isOpen={isOpen} onClose={closeModal} size="5xl">
      <ModalContent>
        <>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ModalHeader>Modify Manager list</ModalHeader>
              {/* Search */}
              <Input
                aria-label="Search"
                variant="bordered"
                isClearable
                size="md"
                classNames={{
                  base: 'w-full',
                  inputWrapper: 'border-1 rounded-lg'
                }}
                className={`w-[300px]`}
                placeholder="Search..."
                startContent={<SearchIcon />}
                value={searchQuery}
                onValueChange={setSearchQuery}
              />
            </div>
          </div>
          <ModalBody>
            {loading ? (
              <Spinner />
            ) : (
              <>
                <Table aria-label="User list">
                  <TableHeader>
                    <TableColumn>SELECT</TableColumn>
                    <TableColumn>PROFILE</TableColumn>
                    <TableColumn>NAME</TableColumn>
                    <TableColumn>DEPARTMENT</TableColumn>
                    <TableColumn>EMAIL</TableColumn>
                  </TableHeader>

                  <TableBody>
                    {currentUsers.map((user) => {
                      const isSelected =
                        latestSelection?.bizplayId === user.bizplayId;
                      return (
                        <TableRow
                          key={user.bizplayId}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-blue-100' : ''
                          }`}
                          onClick={() => setLatestSelection(user)} // select on row click
                        >
                          <TableCell>
                            <input
                              type="radio"
                              name="manager"
                              checked={
                                latestSelection?.bizplayId === user.bizplayId
                              }
                              onChange={() => setLatestSelection(user)}
                              onClick={(e) => e.stopPropagation()}
                            />
                          </TableCell>
                          <TableCell>
                            <div className="h-10 w-10 flex-shrink-0 overflow-hidden rounded-full">
                              <Image
                                src={
                                  user.profilePhoto || '/default_profile.png'
                                }
                                alt={user.name || 'Default Profile'}
                                width={40}
                                height={40}
                                className="h-full w-full object-cover"
                              />
                            </div>
                          </TableCell>
                          <TableCell>{user.name}</TableCell>
                          <TableCell>
                            {typeof user.department === 'string'
                              ? user.department
                              : user.department?.name || '-'}
                          </TableCell>
                          <TableCell>{user.email}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                <div className="flex justify-center px-2">
                  <Pagination
                    isCompact
                    showControls
                    showShadow
                    total={Math.ceil(filteredUsers.length / rowsPerPage)}
                    page={currentPage}
                    onChange={setCurrentPage}
                  />
                </div>
              </>
            )}
          </ModalBody>

          <ModalFooter>
            <Button variant="light" onPress={closeModal}>
              Cancel
            </Button>
            <Button color="primary" onPress={handleConfirm}>
              Confirm
            </Button>
          </ModalFooter>
        </>
      </ModalContent>
    </Modal>
  );
};
