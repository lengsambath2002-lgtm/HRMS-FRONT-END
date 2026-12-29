'use client';
/**
 * PasswordField: the one password input of the public pages (sign in, sign up, setup, new password).
 * A NextUI Input with the auth look and a 40px eye button whose label follows its state
 * ("Show password" / "Hide password").
 *
 * How to use:
 *   <PasswordField label={t('signin.password')} value={pw} onValueChange={setPw}
 *     autoComplete="current-password" isInvalid={tried && !pw} errorMessage={t('signin.passwordRequired')} />
 *
 * Visibility is kept inside unless `visible` + `onVisibleChange` are given (e.g. a new password and
 * its confirmation that show and hide together). Every other prop goes to the NextUI Input.
 */
import * as React from 'react';
import { Input, type InputProps } from '@nextui-org/react';
import { Eye, EyeSlash } from 'iconsax-react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { authInputClassNames } from '@/features/auth/components/AuthShell';

export interface PasswordFieldProps
  extends Omit<InputProps, 'type' | 'endContent'> {
  visible?: boolean;
  onVisibleChange?: (visible: boolean) => void;
  /** hide the eye button (e.g. the confirmation field that follows the first one) */
  noToggle?: boolean;
}

export default function PasswordField({
  visible,
  onVisibleChange,
  noToggle,
  classNames,
  ...props
}: PasswordFieldProps) {
  const { t } = useI18n();
  const [ownVisible, setOwnVisible] = React.useState(false);
  const shown = visible ?? ownVisible;
  const toggle = () => {
    if (onVisibleChange) onVisibleChange(!shown);
    else setOwnVisible(!shown);
  };
  return (
    <Input
      {...props}
      type={shown ? 'text' : 'password'}
      classNames={classNames ?? authInputClassNames}
      endContent={
        noToggle ? undefined : (
          <button
            type="button"
            onClick={toggle}
            aria-label={
              shown ? t('common.hidePassword') : t('common.showPassword')
            }
            className="-mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {shown ? (
              <EyeSlash size={20} color="currentColor" aria-hidden />
            ) : (
              <Eye size={20} color="currentColor" aria-hidden />
            )}
          </button>
        )
      }
    />
  );
}

export { PasswordField };
