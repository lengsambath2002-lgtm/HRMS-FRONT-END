'use client';
import { tx } from '@/lib/i18n/tableKm';
import React, { useEffect, useState } from 'react';
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Input,
  Tabs,
  Tab
} from '@nextui-org/react';
import {
  getOrganizationById,
  updateOrganizationLocation
} from '@/backend/organization';
import toast from 'react-hot-toast';
import { useUserSession } from '@/backend/auth/UserSession';
import { Loader2 } from 'lucide-react';

interface LocationSettingsModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  token?: string; // Add token for API access
}

export default function LocationSettingsModal({
  isOpen,
  onOpenChange,
  token
}: LocationSettingsModalProps) {
  const [selectedTab, setSelectedTab] = useState('AOS');
  // Office location of the signed-in user's own company
  const { userSessionCustom } = useUserSession();
  const orgId: string | undefined =
    userSessionCustom?.use_intt_id || userSessionCustom?.useInttId;
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [range, setRange] = useState('');
  const [latitudeError, setLatitudeError] = useState('');
  const [longitudeError, setLongitudeError] = useState('');
  const [rangeError, setRangeError] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Validate float number input - allow typing decimal point
  const validateFloatInput = (value: string): boolean => {
    // Allow empty string, minus sign, digits, and decimal point
    const floatRegex = /^-?\d*\.?\d*$/;
    return floatRegex.test(value) || value === '';
  };

  // Validate latitude range (-90 to 90)
  const validateLatitude = (value: string): string => {
    if (!value) return '';
    // Don't show error while user is typing decimal point
    if (value.endsWith('.') || value === '-') return '';
    if (!validateFloatInput(value)) return 'Latitude must be a valid number';
    const lat = parseFloat(value);
    if (isNaN(lat)) return 'Latitude must be a valid number';
    if (lat < -90 || lat > 90) return 'Latitude must be between -90 and 90';
    return '';
  };

  // Validate longitude range (-180 to 180)
  const validateLongitude = (value: string): string => {
    if (!value) return '';
    // Don't show error while user is typing decimal point
    if (value.endsWith('.') || value === '-') return '';
    if (!validateFloatInput(value)) return 'Longitude must be a valid number';
    const lng = parseFloat(value);
    if (isNaN(lng)) return 'Longitude must be a valid number';
    if (lng < -180 || lng > 180)
      return 'Longitude must be between -180 and 180';
    return '';
  };

  // Validate range (positive number)
  const validateRange = (value: string): string => {
    if (!value) return '';
    if (!validateFloatInput(value)) return 'Range must be a valid number';
    const rangeValue = parseFloat(value);
    if (isNaN(rangeValue)) return 'Range must be a valid number';
    if (rangeValue <= 0) return 'Range must be greater than 0';
    return '';
  };

  const handleLatitudeChange = (value: string) => {
    // Only allow valid float characters
    if (validateFloatInput(value)) {
      setLatitude(value);
      setLatitudeError(validateLatitude(value));
    }
  };

  const handleLongitudeChange = (value: string) => {
    // Only allow valid float characters
    if (validateFloatInput(value)) {
      setLongitude(value);
      setLongitudeError(validateLongitude(value));
    }
  };

  const handleRangeChange = (value: string) => {
    // Only allow valid float characters
    if (validateFloatInput(value)) {
      setRange(value);
      setRangeError(validateRange(value));
    }
  };

  const handleSave = async () => {
    // Validate before saving
    const latError = validateLatitude(latitude);
    const lngError = validateLongitude(longitude);
    const rangeError = validateRange(range);

    setLatitudeError(latError);
    setLongitudeError(lngError);
    setRangeError(rangeError);

    if (latError || lngError || rangeError) {
      return; // Don't save if there are validation errors
    }

    if (!token) {
      toast.error('Authentication token is required');
      return;
    }

    if (!orgId) {
      toast.error('Company not found in your session. Please sign in again.');
      return;
    }

    setSaving(true);
    try {
      const response = await updateOrganizationLocation(orgId, {
        lat: parseFloat(latitude),
        lng: parseFloat(longitude),
        range: parseFloat(range)
      });

      if (response.status === 200) {
        toast.success('Location settings updated successfully');
        onOpenChange(false);
      } else {
        toast.error('Failed to update location settings');
      }
    } catch (error) {
      toast.error('Error updating location settings');
    } finally {
      setSaving(false);
    }
  };

  const fetchLocationSettings = async () => {
    if (!token || !orgId) return;

    setLoading(true);
    try {
      const res = await getOrganizationById(orgId);
      const data = res.data.payload;

      if (data) {
        setLatitude(data.lat?.toString() || '');
        setLongitude(data.lng?.toString() || '');
        setRange(data.range?.toString() || '');
      }
    } catch (error) {
      toast.error('Error fetching location settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && token && orgId) {
      fetchLocationSettings();
    }
  }, [isOpen, token, orgId]);

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      size="md"
      backdrop="blur"
      classNames={{
        backdrop:
          'z-50 bg-overlay/50 backdrop-opacity-disabled w-screen h-screen fixed inset-0 !backdrop-blur-0'
      }}
    >
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader className="flex flex-col gap-1">
              {tx('Location Settings')}
            </ModalHeader>
            <ModalBody>
              <div className="space-y-4">
                {/* Location Inputs */}
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Latitude
                    </label>
                    <Input
                      type="text"
                      placeholder={tx('Enter latitude (e.g., 11.5564)')}
                      value={latitude}
                      onChange={(e) => handleLatitudeChange(e.target.value)}
                      className="w-full"
                      isInvalid={!!latitudeError}
                      errorMessage={latitudeError}
                      isDisabled={loading}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Longitude
                    </label>
                    <Input
                      type="text"
                      placeholder={tx('Enter longitude (e.g., 104.9282)')}
                      value={longitude}
                      onChange={(e) => handleLongitudeChange(e.target.value)}
                      className="w-full"
                      isInvalid={!!longitudeError}
                      errorMessage={longitudeError}
                      isDisabled={loading}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      {tx('Range (meters)')}
                    </label>
                    <Input
                      type="text"
                      placeholder={tx('Enter range in meters (e.g., 20)')}
                      value={range}
                      onChange={(e) => handleRangeChange(e.target.value)}
                      className="w-full"
                      isInvalid={!!rangeError}
                      errorMessage={rangeError}
                      isDisabled={loading}
                    />
                  </div>
                </div>
              </div>
            </ModalBody>
            <ModalFooter>
              <Button
                variant="bordered"
                onPress={onClose}
                isDisabled={saving}
                className="h-8 rounded-lg border"
              >
                {tx('Cancel')}
              </Button>
              <Button
                color="primary"
                onPress={handleSave}
                isLoading={saving}
                isDisabled={loading}
                className="h-8 rounded-lg bg-[#596AF4] text-white"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
