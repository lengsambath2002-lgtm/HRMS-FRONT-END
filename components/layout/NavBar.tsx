'use client';
import // Modal,
// ModalContent,
// ModalBody,
// useDisclosure,
// User,
// Card,
// CardBody
'@nextui-org/react';
// import ThemeToggle from '@/components/layout/ThemeToggle/theme-toggle';
import { cn } from '@/lib/utils';
import Image from 'next/image';

// import {
//   DropdownMenu,
//   DropdownMenuContent,
//   DropdownMenuGroup,
//   DropdownMenuItem,
//   DropdownMenuLabel,
//   DropdownMenuSeparator,
//   DropdownMenuTrigger
// } from '@/components/ui/dropdown-menu';

// import { app } from '@/backend/firebase';
// import { getAuth, signOut } from 'firebase/auth';
// import { useRouter } from 'next/navigation';

import kosign from '../../public/logo/kosign.png';
// import { useDispatch, useSelector } from 'react-redux';
// import { RootState } from '@/app/service/Redux/store/store';
// // import { getSession } from '@/backend/ihttp';
// import { clear_session, get_session } from '@/app/service/Redux/userDataSlice';
import React from 'react';

export default function NavBar() {
  // const router = useRouter();

  // const { onOpen } = useDisclosure();

  // const dispatch = useDispatch();
  // const session = useSelector((state: RootState) => state.usersLMS.session);

  // const disptach_session = async () => {
  //   try {
  //     const session = await getSession();
  //     dispatch(get_session(session));
  //   } catch (error) {
  //     console.error(`Error fetching session: ${error}`);
  //   }
  // };
  // React.useEffect(() => {
  //   disptach_session();
  // }, []);

  // Function handle click profile
  // const handleProfileClick = () => {
  //   onOpen();
  // };

  // On click log out
  // const handleLogout = async () => {
  //   dispatch(get_session(null)); // Crear session from Redux
  //   // Remove token
  //   localStorage.removeItem('tid');
  //   localStorage.removeItem('authToken');

  //   dispatch(clear_session());
  //   router.push('/login');
  // };

  return (
    <div className="supports-backdrop-blur:bg-background/60 fixed left-0 right-0 top-0 z-20 border-b bg-background/95 backdrop-blur">
      <nav className="flex h-16 items-center justify-between px-4">
        <div className="hidden lg:block">
          <span className="flex items-center gap-2 text-[16px] font-semibold text-black dark:text-white">
            <Image
              width={35}
              height={35}
              alt="NextUI hero Image"
              src={kosign}
            />
            {`KOSIGN (CAMBODIA) INVESTMENT CO., LTD`}
          </span>
        </div>
        <div className={cn('block lg:!hidden')}></div>

        <div className="mr-8 flex items-center gap-2">
          {/* <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <User
                                as="button"
                                avatarProps={{
                                    isBordered: false,
                                    src: session?.prfl_PHTG
                                }}
                                className="transition-transform"
                                name={session?.flnm}
                                description={session?.eml}
                            />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent className="w-56">
                            <DropdownMenuLabel>My Account</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            <DropdownMenuGroup>
                                <DropdownMenuItem
                                    className="cursor-pointer"
                                    onClick={handleProfileClick}
                                >
                                    Profile
                                </DropdownMenuItem>
                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                            <DropdownMenuLabel>My Company</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            <DropdownMenuGroup>
                                <DropdownMenuItem>
                                    <span className="flex items-center gap-2 dark:text-white">
                                        <Image
                                            width={20}
                                            height={20}
                                            alt="NextUI hero Image"
                                            src={kosign}
                                        />
                                        {`Kosign`}
                                    </span>
                                </DropdownMenuItem>
                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                                className="cursor-pointer"
                                onClick={handleLogout}
                            >
                                Log out
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                    <ThemeToggle /> */}
        </div>
      </nav>
    </div>
  );
}
