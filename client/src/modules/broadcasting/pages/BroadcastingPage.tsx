import React, { useState, useEffect, useCallback } from 'react';
import { Send, BarChart2 } from 'lucide-react';
import { PageHeader } from '../../../components/common';
import { Badge } from '../../../components/ui';
import { NewBroadcastView } from '../components/NewBroadcastView';
import { BroadcastTrackerView } from '../components/BroadcastTrackerView';
import { applicationService } from '../../../services/application.service';
import type { Application } from '../../../types/application.types';

export const BroadcastingPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'NEW_BROADCAST' | 'TRACKER'>('NEW_BROADCAST');
  const [applications, setApplications] = useState<Application[]>([]);

  // Fetch applications
  const fetchApplications = useCallback(async () => {
    try {
      const res = await applicationService.getApplications({ limit: 100 });
      setApplications(res.applications || []);
    } catch (err: unknown) {
      console.warn('Could not load applications for broadcasting:', err);
    }
  }, []);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  return (
    <div className="page-container" style={{ maxWidth: '1440px' }}>
      {/* Page Header */}
      <PageHeader
        title="WhatsApp Broadcast & Campaign Hub"
        description="Dispatch single or bulk WhatsApp template messages with custom headers and dynamic variables, upload Excel recipient lists, and monitor live delivery statuses."
        badge={
          <Badge variant="primary" size="sm">
            Meta Cloud API
          </Badge>
        }
      />

      {/* Main Mode Tabs */}
      <div className="broadcast-tabs-container">
        <button
          type="button"
          className={`broadcast-tab-btn ${activeTab === 'NEW_BROADCAST' ? 'active' : ''}`}
          onClick={() => setActiveTab('NEW_BROADCAST')}
        >
          <Send size={15} /> Send Message & New Broadcast
        </button>

        <button
          type="button"
          className={`broadcast-tab-btn ${activeTab === 'TRACKER' ? 'active' : ''}`}
          onClick={() => setActiveTab('TRACKER')}
        >
          <BarChart2 size={15} /> Dispatch Tracker & Status Logs
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'NEW_BROADCAST' ? (
        <NewBroadcastView
          applications={applications}
          onBroadcastSuccess={() => setActiveTab('TRACKER')}
        />
      ) : (
        <BroadcastTrackerView applications={applications} />
      )}
    </div>
  );
};
