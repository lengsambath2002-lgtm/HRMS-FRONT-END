'use client';
import { useEffect, useState } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Edit } from 'iconsax-react';
import toast from 'react-hot-toast';
import debounce from 'lodash.debounce';
import {
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  Button,
  Dropdown,
  DropdownTrigger,
  DropdownMenu,
  DropdownItem,
  SharedSelection,
  Pagination,
  Spinner,
  Input,
  User,
  Tooltip,
  Modal,
  ModalContent,
  ModalHeader,
  useDisclosure,
  ModalFooter,
  ModalBody,
  Avatar
} from '@nextui-org/react';
import { listAllUsers } from '@/backend/listsAllUsers';
// import { getSummary } from '@/backend/summary';

interface User {
  id: number;
  fullName: string;
  position: string;
  department: string;
  email: string;
  profilePhoto: string;
}
const showToast = debounce((message) => {
  toast.error(message);
}, 100);
const Page = () => {
  const [filter, setFilter] = useState('admin');
  const [users, setUsers] = useState<User[]>([]);
  const [selectedValue, setSelectedValue] = useState('Admins');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  // const [totalAttend, setTotalAttend] = useState<any>(0);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  // Modal state
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  const [selectedUser, setSelectedUser] = useState<User | null>(null); // State to hold selected user data

  const fetchData = (role: string) => {
    setLoading(true);
    listAllUsers(role)
      .then((response) => {
        if (response.data.status) {
          setUsers(response.data.payload);
        }
      })
      .catch((error) => showToast(`${error}`))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const role =
      filter === 'admin'
        ? 'HR_ADMIN'
        : filter === 'manager'
        ? 'MANAGER_ADMIN'
        : 'USER';
    fetchData(role);
  }, [filter]);

  const handleSelectionChange = (keys: SharedSelection) => {
    const selectedKey = keys.size > 0 ? Array.from(keys)[0] : null;
    if (selectedKey) {
      let role;
      if (selectedKey === 'admin') {
        role = 'admin';
        setSelectedValue('HR Admin');
      } else if (selectedKey === 'manager') {
        role = 'manager';
        setSelectedValue('Manager Admin');
      } else {
        role = 'user';
        setSelectedValue('Users');
      }
      setFilter(role);
    }
  };

  const indexOfLastUser = currentPage * itemsPerPage;
  const indexOfFirstUser = indexOfLastUser - itemsPerPage;

  const filteredUsers = users.filter(
    (user) =>
      user.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.position.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.department.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const currentUsers = filteredUsers.slice(indexOfFirstUser, indexOfLastUser);
  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage);

  const handleEditClick = (user: User) => {
    setSelectedUser(user); // Set the selected user data
    onOpen(); // Open modal
  };

  return (
    <>
      <ScrollArea className="h-full">
        <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
          <div className="flex items-center justify-between space-y-2">
            <h2 className="mb-3 text-center text-2xl font-bold sm:text-3xl">
              <span className="gradient-text mr-2">
                <span className="flex items-center gap-2 text-[#596AF4] dark:text-white">
                  Annual Leave Management
                </span>
              </span>
            </h2>
          </div>

          {/* Search Input */}
          <Input
            variant="bordered"
            type="text"
            size="md"
            placeholder="Type to search..."
            className={`sm:max-w-[30%]`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />

          <div className="mb-4 flex justify-between">
            <Dropdown>
              <DropdownTrigger>
                <Button variant="bordered" className="capitalize">
                  {selectedValue}
                </Button>
              </DropdownTrigger>
              <DropdownMenu
                aria-label="Role selection"
                variant="flat"
                disallowEmptySelection
                selectionMode="single"
                selectedKeys={new Set([filter])}
                onSelectionChange={handleSelectionChange}
              >
                <DropdownItem key="user">Users</DropdownItem>
                <DropdownItem key="admin">HR Admin</DropdownItem>
                <DropdownItem key="manager">Manager Admin</DropdownItem>
              </DropdownMenu>
            </Dropdown>
          </div>

          <Table aria-label="Filtered user table">
            <TableHeader>
              <TableColumn>USER</TableColumn>
              <TableColumn>POSITION</TableColumn>
              <TableColumn>DEPARTMENT</TableColumn>
              <TableColumn>EMAIL</TableColumn>
              <TableColumn>ACTION</TableColumn>
            </TableHeader>
            <TableBody
              emptyContent={
                <div className="flex h-48 items-center justify-center">
                  {loading ? <Spinner /> : <p>No results available</p>}
                </div>
              }
            >
              {currentUsers.length > 0 && !loading
                ? currentUsers.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell>
                        <User
                          avatarProps={{ radius: 'lg', src: user.profilePhoto }}
                          name={user.fullName}
                          description={user.email}
                        ></User>
                      </TableCell>
                      <TableCell>{user.position}</TableCell>
                      <TableCell>{user.department}</TableCell>
                      <TableCell>{user.email}</TableCell>
                      <TableCell>
                        <Tooltip content="Set annual leave">
                          <span
                            className="cursor-pointer text-lg text-default-400 active:opacity-50"
                            onClick={() => {
                              handleEditClick(user);
                              onOpen();
                            }}
                          >
                            <Edit />
                          </span>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))
                : []}
            </TableBody>
          </Table>

          <div className="flex items-center justify-between px-2 py-2">
            <span className="w-[30%] text-small text-default-400"></span>
            <Pagination
              isCompact
              showControls
              showShadow
              color="secondary"
              page={currentPage}
              total={totalPages}
              onChange={(page) => setCurrentPage(page)}
            />
          </div>
        </div>
      </ScrollArea>

      {/* Modal */}
      <Modal isOpen={isOpen} onOpenChange={onOpenChange} backdrop="blur">
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader className="flex justify-center">
                <Avatar
                  src={selectedUser?.profilePhoto}
                  size="lg"
                  alt="User Photo"
                  className="h-32 w-32 border-2 border-gray-300 shadow-md"
                />
              </ModalHeader>
              <ModalBody className="px-6 py-4">
                <div className="mb-4 flex flex-col items-center gap-1">
                  <span className="text-xl font-semibold">
                    {selectedUser?.fullName}
                  </span>
                </div>
              </ModalBody>
              <ModalFooter>
                <Button color="primary" onPress={onClose}>
                  Set
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
};

export default Page;
