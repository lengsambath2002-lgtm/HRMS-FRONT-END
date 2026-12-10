'use client';
import { tx } from '@/lib/i18n/tableKm';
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
  Spinner,
  Input
} from '@nextui-org/react';
import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { Loader2, SearchIcon } from 'lucide-react';
import no_data from '@/public/no_data.svg';

export interface User {
  id: number;
  name: string;
  profilePhoto: string;
  department: any;
  email: string;
  loginId: string;
  koreanName?: string;
  flnm?: string;
  eml?: string;
}

export const ListManagerModal = ({
  isOpen,
  setIsOpen,
  selectedManagers,
  onConfirm
}: {
  isOpen: boolean;
  setIsOpen: (v: boolean) => void;
  selectedManagers: User[];
  onConfirm: (managers: User[]) => void;
}) => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [latestSelection, setLatestSelection] = useState<User | null>(null);
  const rowsPerPage = 6;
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
    if (!latestSelection) return;

    const exists = selectedManagers.find(
      (u) => u.loginId === latestSelection.loginId
    );

    const result = exists
      ? [...selectedManagers]
      : [...selectedManagers, latestSelection];

    onConfirm(result);
    closeModal();
  };

  useEffect(() => {
    if (!isOpen) return;

    setLoading(true);
    listAllUsers(role)
      .then((res) => {
        setUsers(res.data.payload);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [isOpen]);

  const filteredUsers = users.filter((user) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    // Same search logic as client.tsx (user id object): name, department, email, flnm, eml + koreanName
    const name = (user.name || '').toLowerCase();
    const email = (user.email || user.eml || '').toLowerCase();
    const flnm = (user.flnm || '').toLowerCase();
    const eml = (user.eml || '').toLowerCase();
    return (
      name.includes(q) ||
      email.includes(q) ||
      flnm.includes(q) ||
      eml.includes(q)
    );
  });
  const indexOfLastUser = currentPage * rowsPerPage;
  const indexOfFirstUser = indexOfLastUser - rowsPerPage;
  const currentUsers = filteredUsers.slice(indexOfFirstUser, indexOfLastUser);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery]);

  return (
    <Modal isOpen={isOpen} onClose={closeModal} size="5xl">
      <ModalContent>
        <>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ModalHeader>{tx('Manager List')}</ModalHeader>
              {/* Search */}
              <Input
                aria-label={tx('Search')}
                variant="bordered"
                isClearable
                size="md"
                classNames={{
                  base: 'w-full',
                  inputWrapper: 'border-1 rounded-lg'
                }}
                className={`w-[300px]`}
                placeholder={tx('Search...')}
                startContent={<SearchIcon />}
                value={searchQuery}
                onValueChange={setSearchQuery}
              />
            </div>
          </div>
          <ModalBody>
            {loading ? (
              <div className="flex items-center justify-center py-4">
                <div
                  className="h-6 w-6 animate-spin rounded-full border-b-2 border-blue-600"
                  aria-hidden
                />
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="my-12 flex flex-col items-center justify-center gap-2">
                <Image
                  width={150}
                  height={150}
                  alt="No results"
                  src={no_data}
                />
                <p className="text-sm text-default-500">
                  {tx('No results found')}
                </p>
              </div>
            ) : (
              <>
                <Table aria-label={tx('Manager list')}>
                  <TableHeader>
                    <TableColumn>{tx('SELECT')}</TableColumn>
                    <TableColumn>{tx('PROFILE')}</TableColumn>
                    <TableColumn>NAME</TableColumn>
                    <TableColumn>DEPARTMENT</TableColumn>
                    <TableColumn>{tx('EMAIL')}</TableColumn>
                  </TableHeader>

                  <TableBody>
                    {currentUsers.map((user) => {
                      const isSelected =
                        latestSelection?.loginId === user.loginId;

                      return (
                        <TableRow
                          key={user.loginId}
                          className={`cursor-pointer ${
                            isSelected ? 'bg-gray-200 dark:bg-gray-600' : ''
                          }`}
                          onClick={() => setLatestSelection(user)}
                        >
                          <TableCell>
                            <input
                              type="radio"
                              checked={isSelected}
                              onChange={() => setLatestSelection(user)}
                            />
                          </TableCell>

                          <TableCell>
                            <div className="h-10 w-10 overflow-hidden rounded-full">
                              <Image
                                src={
                                  user.profilePhoto || '/default_profile.png'
                                }
                                alt={user.name}
                                width={40}
                                height={40}
                                className="object-cover"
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

                <div className="mt-3 flex justify-center">
                  <Pagination
                    isCompact
                    showControls
                    total={Math.ceil(filteredUsers.length / rowsPerPage)}
                    page={currentPage}
                    onChange={setCurrentPage}
                  />
                </div>
              </>
            )}
          </ModalBody>

          <ModalFooter>
            <Button
              variant="bordered"
              onPress={closeModal}
              className="h-8 rounded-lg border"
            >
              {tx('Cancel')}
            </Button>
            <Button
              color="primary"
              onPress={handleConfirm}
              className="h-8 rounded-lg bg-[#596AF4] text-white"
              isDisabled={!latestSelection}
            >
              {tx('Confirm')}
            </Button>
          </ModalFooter>
        </>
      </ModalContent>
    </Modal>
  );
};
