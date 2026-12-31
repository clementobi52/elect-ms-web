'use client';
import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';

export default function WardAgentsRedirect() {
  const params = useParams();
  const router = useRouter();
  const wardId = params.wardId as string;
  useEffect(() => {
    if (wardId) router.replace(`/admin/ward/${wardId}`);
  }, [wardId, router]);
  return null;
}
