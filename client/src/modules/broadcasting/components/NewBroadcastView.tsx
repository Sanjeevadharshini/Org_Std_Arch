import React, { useState, useEffect, useMemo, useCallback } from 'react';
import * as XLSX from 'xlsx';
import {
  Send,
  Upload,
  Download,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Eye
} from 'lucide-react';
import { Button, Input, Dropdown, Badge } from '../../../components/ui';
import type { DropdownOption } from '../../../components/ui/Dropdown/Dropdown.types';
import type { Application } from '../../../types/application.types';
import type { Template } from '../../../types';
import { templateService } from '../../../services/template.service';
import { broadcastService } from '../../../services/broadcast.service';
import type { BroadcastRecipientItem } from '../../../types/broadcast.types';
import { toast } from 'sonner';
import Swal from 'sweetalert2';

interface NewBroadcastViewProps {
  applications: Application[];
  onBroadcastSuccess: () => void;
}

// Helper: Extract valid variables from text (e.g. {{1}}, {{name}}). Empty {{}} is static in Meta.
const extractVariables = (text?: string): string[] => {
  if (!text) return [];
  const matches = text.match(/\{\{([a-zA-Z0-9_-]+)\}\}/g);
  if (!matches) return [];
  const uniqueVars = new Set<string>();
  matches.forEach((m) => {
    const inner = m.slice(2, -2).trim();
    if (inner) uniqueVars.add(inner);
  });
  return Array.from(uniqueVars);
};

export const NewBroadcastView: React.FC<NewBroadcastViewProps> = ({
  applications,
  onBroadcastSuccess
}) => {
  // 1. Template & Application Selection State
  const [selectedAppId, setSelectedAppId] = useState<string | null>(
    applications[0]?.appId || null
  );
  const [approvedTemplates, setApprovedTemplates] = useState<Template[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [selectedTemplateName, setSelectedTemplateName] = useState<string | null>(null);
  const [currentTemplate, setCurrentTemplate] = useState<Template | null>(null);

  // Campaign Title & Default Media Header State
  const [campaignTitle, setCampaignTitle] = useState('');
  const [defaultHeaderMediaUrl, setDefaultHeaderMediaUrl] = useState('');

  // 2. Recipient Entry Mode: 'MANUAL' | 'EXCEL'
  const [recipientMode] = useState<'MANUAL' | 'EXCEL'>('MANUAL');

  // Manual Recipients Form State
  const [manualPhone, setManualPhone] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualHeaderVar, setManualHeaderVar] = useState('');
  const [manualHeaderMedia, setManualHeaderMedia] = useState('');
  const [manualBodyVars, setManualBodyVars] = useState<Record<string, string>>({});
  const [manualList, setManualList] = useState<BroadcastRecipientItem[]>([]);

  // Excel / CSV Upload State
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [excelColumns, setExcelColumns] = useState<string[]>([]);
  const [excelRawRows, setExcelRawRows] = useState<Record<string, any>[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  // Column Mappings for Excel
  const [phoneColumn, setPhoneColumn] = useState<string>('');
  const [nameColumn, setNameColumn] = useState<string>('');
  const [headerVarColumn, setHeaderVarColumn] = useState<string>('');
  const [headerMediaColumn, setHeaderMediaColumn] = useState<string>('');
  const [varColumnMappings, setVarColumnMappings] = useState<Record<string, string>>({});

  // Carousel and Dynamic Button states
  const [carouselCardMediaUrls, setCarouselCardMediaUrls] = useState<string[]>([]);
  const [defaultButtonUrlParam, setDefaultButtonUrlParam] = useState<string>('');

  // Dispatching Progress State
  const [dispatching, setDispatching] = useState(false);
  const [dispatchProgress, setDispatchProgress] = useState({ current: 0, total: 0 });

  // Load Approved Templates
  const fetchTemplates = useCallback(async () => {
    try {
      setLoadingTemplates(true);
      const res = await templateService.getTemplates({ status: 'APPROVED', limit: 100 });
      setApprovedTemplates(res.templates || []);
    } catch (err: unknown) {
      console.warn('Could not load approved templates:', err);
    } finally {
      setLoadingTemplates(false);
    }
  }, []);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  // Filter templates: belonging to selected app OR common
  const filteredTemplates = useMemo(() => {
    if (!selectedAppId) return approvedTemplates;
    return approvedTemplates.filter((t) => {
      const isCommon =
        t.applicationId === 'COMMON' ||
        t.applicationId === 'ALL' ||
        t.applicationIds?.includes('COMMON') ||
        t.applicationIds?.includes('ALL') ||
        t.name.startsWith('common') ||
        t.name === 'hello_world';
      const isAssigned =
        t.applicationId === selectedAppId || t.applicationIds?.includes(selectedAppId);
      return isCommon || isAssigned;
    });
  }, [approvedTemplates, selectedAppId]);

  // Handle Template Selection
  const handleSelectTemplate = (templateName: string | null) => {
    setSelectedTemplateName(templateName);
    if (!templateName) {
      setCurrentTemplate(null);
      return;
    }
    const found = approvedTemplates.find((t) => t.name === templateName);
    if (found) {
      setCurrentTemplate(found);
      if (!campaignTitle.trim() || campaignTitle.includes(' Broadcast - ')) {
        const now = new Date();
        const dateStr = now.toLocaleDateString();
        const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setCampaignTitle(`${found.name.replace(/_/g, ' ')} Broadcast - ${dateStr} ${timeStr}`);
      }
    }
  };

  // Inspect Template Components
  const templateHeaderComp = useMemo(() => {
    return currentTemplate?.components?.find((c) => c.type === 'HEADER');
  }, [currentTemplate]);

  const templateBodyComp = useMemo(() => {
    return currentTemplate?.components?.find((c) => c.type === 'BODY');
  }, [currentTemplate]);

  const templateFooterComp = useMemo(() => {
    return currentTemplate?.components?.find((c) => c.type === 'FOOTER');
  }, [currentTemplate]);

  // Header Variables (e.g. Hello {{}}! -> ['1'])
  const headerVariableKeys = useMemo(() => {
    if (templateHeaderComp?.format !== 'TEXT' || !templateHeaderComp?.text) return [];
    return extractVariables(templateHeaderComp.text);
  }, [templateHeaderComp]);

  const hasHeaderVariables = headerVariableKeys.length > 0;
  const hasMediaHeader = ['IMAGE', 'DOCUMENT', 'VIDEO'].includes(templateHeaderComp?.format || '');

  // Body Variables
  const bodyVariableKeys = useMemo(() => {
    if (!templateBodyComp?.text) return [];
    return extractVariables(templateBodyComp.text);
  }, [templateBodyComp]);

  // Carousel Component Detection
  const carouselComp = useMemo(() => {
    return currentTemplate?.components?.find((c: any) => c.type === 'CAROUSEL');
  }, [currentTemplate]);
  const isCarousel = Boolean(carouselComp && Array.isArray((carouselComp as any).cards));
  const carouselCards: any[] = useMemo(() => {
    return isCarousel ? (carouselComp as any).cards : [];
  }, [isCarousel, carouselComp]);

  // Dynamic URL Button Detection
  const dynamicUrlButton = useMemo(() => {
    const buttonComp = currentTemplate?.components?.find((c: any) => c.type === 'BUTTONS');
    if (!buttonComp || !Array.isArray((buttonComp as any).buttons)) return null;
    return (buttonComp as any).buttons.find(
      (b: any) => b.type === 'URL' && /\{\{([a-zA-Z0-9_-]+)\}\}/.test(b.url || '')
    ) || null;
  }, [currentTemplate]);

  // Initialize or reset carousel card URLs and dynamic button param on template switch
  useEffect(() => {
    if (isCarousel && carouselCards.length > 0) {
      const fallback = [
        'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800',
        'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800',
        'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=800'
      ];
      setCarouselCardMediaUrls(carouselCards.map((_, idx) => fallback[idx % fallback.length]));
    } else {
      setCarouselCardMediaUrls([]);
    }
    setDefaultButtonUrlParam('');
  }, [isCarousel, carouselCards]);

  // Format and validate phone numbers
  const cleanAndValidatePhone = (phone: string): { clean: string; isValid: boolean; error?: string } => {
    const digits = phone.replace(/[^0-9]/g, '');
    if (digits.length < 10) {
      return { clean: digits, isValid: false, error: 'Must be at least 10 digits' };
    }
    return { clean: digits, isValid: true };
  };

  // Action: Add Manual Recipient
  const handleAddManualRecipient = () => {
    if (!manualPhone.trim()) {
      toast.error('Please enter a phone number.');
      return;
    }

    const { clean, isValid, error } = cleanAndValidatePhone(manualPhone);
    if (!isValid) {
      toast.error(`Invalid phone number: ${error}`);
      return;
    }

    // Check duplicate in manual list
    if (manualList.some((r) => r.phone === clean)) {
      toast.warning(`Recipient ${clean} is already added.`);
      return;
    }

    setManualList((prev) => [
      ...prev,
      {
        phone: clean,
        name: manualName.trim() || undefined,
        headerText: manualHeaderVar.trim() || undefined,
        headerMediaUrl: manualHeaderMedia.trim() || undefined,
        variables: { ...manualBodyVars },
        isValid: true
      }
    ]);

    // Reset manual form
    setManualPhone('');
    setManualName('');
    setManualHeaderVar('');
    setManualHeaderMedia('');
    setManualBodyVars({});
    toast.success(`Recipient ${clean} added!`);
  };

  const handleRemoveManualRecipient = (index: number) => {
    setManualList((prev) => prev.filter((_, i) => i !== index));
  };

  // Action: Parse Uploaded Excel / CSV File
  const processExcelFile = (file: File) => {
    setExcelFile(file);
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        const workbook = XLSX.read(data, { type: 'binary' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const rawJson = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' });

        if (rawJson.length === 0) {
          toast.error('The uploaded file contains no data rows.');
          return;
        }

        const headers = Object.keys(rawJson[0]);
        setExcelColumns(headers);
        setExcelRawRows(rawJson);

        // Auto-detect Phone column
        const phoneMatch = headers.find((h) =>
          /phone|mobile|contact|cell|number|tel|whatsapp/i.test(h)
        );
        if (phoneMatch) setPhoneColumn(phoneMatch);
        else if (headers[0]) setPhoneColumn(headers[0]);

        // Auto-detect Name column
        const nameMatch = headers.find((h) => /name|user|customer|recipient/i.test(h));
        if (nameMatch) setNameColumn(nameMatch);

        // Auto-detect Header Variable column
        if (hasHeaderVariables) {
          const headerVarMatch = headers.find((h) =>
            /header.*var|header.*name|headervar|header/i.test(h)
          );
          if (headerVarMatch) setHeaderVarColumn(headerVarMatch);
        }

        // Auto-detect Header Media column
        if (hasMediaHeader) {
          const mediaMatch = headers.find((h) =>
            /media|image|pdf|document|photo|video|banner/i.test(h)
          );
          if (mediaMatch) setHeaderMediaColumn(mediaMatch);
        }

        // Auto-detect body variable columns
        const autoMappings: Record<string, string> = {};
        bodyVariableKeys.forEach((key, idx) => {
          const directMatch = headers.find(
            (h) => h.toLowerCase() === `var_${key}` || h.toLowerCase() === `var${key}` || h.toLowerCase() === key.toLowerCase()
          );
          if (directMatch) {
            autoMappings[key] = directMatch;
          } else if (headers[idx + 2]) {
            autoMappings[key] = headers[idx + 2];
          }
        });
        setVarColumnMappings(autoMappings);

        toast.success(`Excel parsed! Loaded ${rawJson.length} contact rows.`);
      } catch (err: unknown) {
        toast.error('Failed to parse Excel file. Please ensure it is a valid .xlsx, .xls, or .csv file.');
      }
    };

    reader.readAsBinaryString(file);
  };

  // Handle Drag & Drop
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processExcelFile(e.dataTransfer.files[0]);
    }
  };

  // Action: Download Sample Excel Template with exact Header & Body Variable columns
  const handleDownloadSampleExcel = () => {
    const sampleHeaders: Record<string, string> = {
      Phone: '919876543210',
      Name: 'Karthik Raja'
    };

    if (hasHeaderVariables) {
      headerVariableKeys.forEach((hk) => {
        sampleHeaders[`Header_Var_${hk}`] = `Header Value ${hk}`;
      });
    }

    if (hasMediaHeader) {
      sampleHeaders['Header_Media_URL'] = 'https://images.unsplash.com/photo-1583939003579-730e3918a45a?w=800';
    }

    if (isCarousel) {
      carouselCards.forEach((_, idx) => {
        sampleHeaders[`Card_${idx + 1}_Image_URL`] = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800';
      });
    }

    if (dynamicUrlButton) {
      sampleHeaders['Button_URL_Param'] = 'order-12345';
    }

    bodyVariableKeys.forEach((bk) => {
      sampleHeaders[`Var_${bk}`] = `Sample Value ${bk}`;
    });

    const sampleData = [
      sampleHeaders,
      {
        Phone: '919812345678',
        Name: 'Divya Krishnan',
        ...(hasHeaderVariables
          ? headerVariableKeys.reduce((acc, hk) => ({ ...acc, [`Header_Var_${hk}`]: `Header Value ${hk}` }), {})
          : {}),
        ...(hasMediaHeader ? { Header_Media_URL: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800' } : {}),
        ...(isCarousel
          ? carouselCards.reduce((acc, _, idx) => ({ ...acc, [`Card_${idx + 1}_Image_URL`]: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800' }), {})
          : {}),
        ...(dynamicUrlButton ? { Button_URL_Param: 'order-67890' } : {}),
        ...bodyVariableKeys.reduce((acc, bk) => ({ ...acc, [`Var_${bk}`]: `Value ${bk}` }), {})
      }
    ];

    const worksheet = XLSX.utils.json_to_sheet(sampleData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Recipients');

    const fileName = `${currentTemplate ? currentTemplate.name : 'whatsapp'}_broadcast_sample.xlsx`;
    XLSX.writeFile(workbook, fileName);
    toast.success(`Downloaded sample template: ${fileName}`);
  };

  // Compute Parsed Excel Recipients with Validations
  const parsedExcelRecipients = useMemo<BroadcastRecipientItem[]>(() => {
    if (!phoneColumn || excelRawRows.length === 0) return [];

    return excelRawRows.map((row) => {
      const rawPhone = String(row[phoneColumn] || '').trim();
      const rawName = nameColumn ? String(row[nameColumn] || '').trim() : undefined;
      const rawHeaderVar = headerVarColumn ? String(row[headerVarColumn] || '').trim() : undefined;
      const rawMediaUrl = headerMediaColumn ? String(row[headerMediaColumn] || '').trim() : undefined;

      const { clean, isValid, error } = cleanAndValidatePhone(rawPhone);

      const mappedVars: Record<string, string> = {};
      Object.keys(varColumnMappings).forEach((vKey) => {
        const col = varColumnMappings[vKey];
        if (col && row[col] !== undefined) {
          mappedVars[vKey] = String(row[col]).trim();
        }
      });

      // Map Carousel card images if available in Excel
      let rowCardMediaUrls: string[] | undefined = undefined;
      if (isCarousel && carouselCards.length > 0) {
        rowCardMediaUrls = carouselCards.map((_, idx) => {
          const matchedCol = excelColumns.find((h) =>
            new RegExp(`card[_-]?${idx + 1}[_-]?image`, 'i').test(h)
          );
          const colVal = matchedCol ? String(row[matchedCol] || '').trim() : '';
          return colVal || carouselCardMediaUrls[idx] || '';
        });
      }

      // Map Dynamic Button URL parameter if available in Excel
      let rowButtonUrlParam: string | undefined = undefined;
      if (dynamicUrlButton) {
        const matchedBtnCol = excelColumns.find((h) =>
          /button|btn.*url|btn.*param|url.*param/i.test(h)
        );
        const btnVal = matchedBtnCol ? String(row[matchedBtnCol] || '').trim() : '';
        rowButtonUrlParam = btnVal || defaultButtonUrlParam || undefined;
      }

      return {
        phone: clean || rawPhone,
        name: rawName,
        headerText: rawHeaderVar,
        headerMediaUrl: rawMediaUrl,
        cardMediaUrls: rowCardMediaUrls,
        buttonUrlParam: rowButtonUrlParam,
        variables: mappedVars,
        isValid,
        validationError: error
      };
    });
  }, [
    phoneColumn,
    nameColumn,
    headerVarColumn,
    headerMediaColumn,
    varColumnMappings,
    excelRawRows,
    excelColumns,
    isCarousel,
    carouselCards,
    carouselCardMediaUrls,
    dynamicUrlButton,
    defaultButtonUrlParam
  ]);

  // Total Valid Recipients Ready to Dispatch
  const activeRecipients = useMemo(() => {
    if (recipientMode === 'MANUAL') {
      return manualList.filter((r) => r.isValid !== false);
    }
    return parsedExcelRecipients.filter((r) => r.isValid);
  }, [recipientMode, manualList, parsedExcelRecipients]);

  const invalidRecipientCount = useMemo(() => {
    if (recipientMode === 'MANUAL') return 0;
    return parsedExcelRecipients.filter((r) => !r.isValid).length;
  }, [recipientMode, parsedExcelRecipients]);

  // Live Bubble Header Text (Resolves variable with first recipient's header variable)
  const livePreviewHeader = useMemo(() => {
    if (templateHeaderComp?.format !== 'TEXT' || !templateHeaderComp?.text) return '';
    if (!hasHeaderVariables) return templateHeaderComp.text;
    let text = templateHeaderComp.text;
    const sampleRecipient = activeRecipients[0];
    const sampleHeaderVal = sampleRecipient?.headerText || `{{${headerVariableKeys[0] || '1'}}}`;
    headerVariableKeys.forEach((key) => {
      text = text.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), sampleHeaderVal);
    });
    return text;
  }, [templateHeaderComp, hasHeaderVariables, headerVariableKeys, activeRecipients]);

  // Live Bubble Body with Sample or First Recipient Values
  const livePreviewBody = useMemo(() => {
    if (!templateBodyComp?.text) return '';
    let text = templateBodyComp.text;
    const sampleRecipient = activeRecipients[0];

    bodyVariableKeys.forEach((key) => {
      const val = sampleRecipient?.variables?.[key] || `{{${key}}}`;
      text = text.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), val);
    });
    return text;
  }, [templateBodyComp, bodyVariableKeys, activeRecipients]);

  // Action: Launch Broadcast Dispatch
  const handleLaunchBroadcast = async () => {
    if (!selectedAppId) {
      toast.error('Please select an Application.');
      return;
    }
    if (!currentTemplate) {
      toast.error('Please select an approved Meta Template.');
      return;
    }
    if (activeRecipients.length === 0) {
      toast.error('Please add at least 1 valid recipient.');
      return;
    }
    if (dynamicUrlButton) {
      const missingBtnParam = activeRecipients.some((r) => !r.buttonUrlParam && !defaultButtonUrlParam.trim());
      if (missingBtnParam) {
        toast.error('Dynamic Button URL suffix is required by Meta for this template.');
        return;
      }
    }

    const confirmResult = await Swal.fire({
      title: 'Dispatch WhatsApp Broadcast?',
      html: `
        <div style="text-align: left; font-size: 13.5px; line-height: 1.6;">
          <p><strong>Campaign:</strong> ${campaignTitle || currentTemplate.name}</p>
          <p><strong>Meta Template:</strong> <code>${currentTemplate.name}</code> (${currentTemplate.category})</p>
          <p><strong>Recipients:</strong> <span style="color: var(--primary); font-weight: 700;">${activeRecipients.length} valid contacts</span></p>
          ${invalidRecipientCount > 0 ? `<p style="color: var(--danger); font-size: 12px;">⚠️ Note: ${invalidRecipientCount} invalid rows will be skipped.</p>` : ''}
          <p style="margin-top: 10px; color: var(--text-muted); font-size: 12px;">Messages will be dispatched directly to the WhatsApp Cloud API.</p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: 'var(--primary)',
      cancelButtonColor: 'var(--neutral)',
      confirmButtonText: `Yes, Send to ${activeRecipients.length} Recipients`,
      cancelButtonText: 'Cancel',
      background: 'var(--bg-surface)',
      color: 'var(--text-primary)'
    });

    if (!confirmResult.isConfirmed) return;

    try {
      setDispatching(true);
      setDispatchProgress({ current: 0, total: activeRecipients.length });

      const payload = {
        campaignTitle: campaignTitle.trim() || undefined,
        applicationId: selectedAppId,
        templateName: currentTemplate.name,
        language: currentTemplate.language || 'en_US',
        headerType: (templateHeaderComp?.format as any) || 'NONE',
        headerMediaUrl: defaultHeaderMediaUrl.trim() || undefined,
        carouselCardMediaUrls: carouselCardMediaUrls.length > 0 ? carouselCardMediaUrls : undefined,
        buttonUrlParam: defaultButtonUrlParam.trim() || undefined,
        recipients: activeRecipients.map((r) => ({
          phone: r.phone,
          name: r.name,
          variables: r.variables,
          headerText: r.headerText?.trim() || undefined,
          headerMediaUrl: r.headerMediaUrl?.trim() || defaultHeaderMediaUrl.trim() || undefined,
          cardMediaUrls: r.cardMediaUrls || (carouselCardMediaUrls.length > 0 ? carouselCardMediaUrls : undefined),
          buttonUrlParam: r.buttonUrlParam || defaultButtonUrlParam.trim() || undefined
        }))
      };

      const res = await broadcastService.dispatchBroadcast(payload);

      await Swal.fire({
        title: 'Broadcast Dispatched!',
        html: `
          <div style="font-size: 14px; line-height: 1.6; text-align: left;">
            <p><strong>Total Recipients:</strong> ${res.summary.total}</p>
            <p style="color: var(--success);"><strong>✅ Accepted / Sent:</strong> ${res.summary.sent}</p>
            ${res.summary.failed > 0 ? `<p style="color: var(--danger);"><strong>❌ Immediate Failures:</strong> ${res.summary.failed}</p>` : ''}
            <p style="font-size: 12px; color: var(--text-muted); margin-top: 8px;">
              Delivery receipts (Delivered, Read/Seen) will sync automatically via WhatsApp Cloud API Webhooks.
            </p>
          </div>
        `,
        icon: res.summary.failed === 0 ? 'success' : 'warning',
        confirmButtonText: 'View Dispatch Tracker',
        confirmButtonColor: 'var(--primary)',
        background: 'var(--bg-surface)',
        color: 'var(--text-primary)'
      });

      // Switch to tracking view
      onBroadcastSuccess();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to dispatch broadcast';
      toast.error('Dispatch failed', { description: msg });
    } finally {
      setDispatching(false);
    }
  };

  // Dropdown options
  const appOptions: DropdownOption<string>[] = useMemo(
    () => applications.map((a) => ({ label: a.name, value: a.appId })),
    [applications]
  );

  const templateOptions: DropdownOption<string>[] = useMemo(
    () =>
      filteredTemplates.map((t) => ({
        label: t.name,
        value: t.name,
        subLabel: `${t.category} • ${t.language}`
      })),
    [filteredTemplates]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      {/* ========================================================================= */}
      {/* Step 1: Select Application & Template */}
      {/* ========================================================================= */}
      <div className="card" style={{ padding: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
          <div
            style={{
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              background: 'var(--primary)',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            1
          </div>
          <h3 style={{ fontSize: '15px', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
            Choose Application & Official Approved Template
          </h3>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
          {/* Application Dropdown */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
              Application Profile <span style={{ color: 'var(--danger)' }}>*</span>
            </label>
            <Dropdown
              options={appOptions}
              value={selectedAppId}
              onChange={(val) => {
                setSelectedAppId(val);
                setSelectedTemplateName(null);
                setCurrentTemplate(null);
              }}
              placeholder="Select Application..."
              clearable={false}
            />
          </div>

          {/* Meta Template Dropdown */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
              Meta Approved Template <span style={{ color: 'var(--danger)' }}>*</span>
            </label>
            <Dropdown
              options={templateOptions}
              value={selectedTemplateName}
              onChange={handleSelectTemplate}
              placeholder={!selectedAppId ? 'Select application first...' : 'Select approved template...'}
              loading={loadingTemplates}
              clearable={false}
            />
          </div>

          {/* Campaign Title */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
              Campaign Batch Title (Optional)
            </label>
            <Input
              placeholder="e.g. Diwali Flash Sale / Welcome Batch 1"
              value={campaignTitle}
              onChange={(e) => setCampaignTitle(e.target.value)}
            />
          </div>
        </div>

        {/* Media Header default input (Only if template has IMAGE / DOCUMENT / VIDEO) */}
        {hasMediaHeader && (
          <div style={{ marginTop: '14px' }}>
            <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
              Default Header Media URL ({templateHeaderComp?.format})
            </label>
            <Input
              placeholder="https://images.unsplash.com/... or https://domain.com/brochure.pdf"
              value={defaultHeaderMediaUrl}
              onChange={(e) => setDefaultHeaderMediaUrl(e.target.value)}
              helperText="Default media file. Can also be mapped per recipient via Excel or Manual Entry."
            />
          </div>
        )}

        {/* Carousel Cards Image Customization */}
        {isCarousel && carouselCards.length > 0 && (
          <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                🎠 Carousel Cards Customization ({carouselCards.length} Cards)
              </label>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Customize image URL for each swipeable card
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
              {carouselCards.map((card, idx) => {
                const cardBody = card.components?.find((c: any) => c.type === 'BODY')?.text || `Card #${idx + 1}`;
                const cardHeader = card.components?.find((c: any) => c.type === 'HEADER');
                const hasCardImage = cardHeader && ['IMAGE', 'VIDEO'].includes(cardHeader.format);

                return (
                  <div
                    key={idx}
                    style={{
                      padding: '12px 14px',
                      borderRadius: '8px',
                      backgroundColor: 'var(--bg-subtle)',
                      border: '1px solid var(--border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="badge badge-primary" style={{ fontSize: '11px' }}>
                        Card #{idx + 1}
                      </span>
                      <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {cardBody.slice(0, 36)}...
                      </span>
                    </div>

                    {hasCardImage && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          {carouselCardMediaUrls[idx] && (
                            <img
                              src={carouselCardMediaUrls[idx]}
                              alt={`Card ${idx + 1}`}
                              style={{ width: '40px', height: '40px', borderRadius: '4px', objectFit: 'cover' }}
                              onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
                            />
                          )}
                          <div style={{ flex: 1 }}>
                            <Input
                              placeholder="Image URL (https://...)"
                              value={carouselCardMediaUrls[idx] || ''}
                              onChange={(e) => {
                                const updated = [...carouselCardMediaUrls];
                                updated[idx] = e.target.value;
                                setCarouselCardMediaUrls(updated);
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Dynamic URL Button Customization */}
        {dynamicUrlButton && (
          <div style={{ marginTop: '14px', padding: '12px 14px', borderRadius: '8px', backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--primary-border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <span className="badge badge-primary" style={{ fontSize: '11px' }}>
                Dynamic Button URL *
              </span>
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                {dynamicUrlButton.text} ({dynamicUrlButton.url}) — <span style={{ color: 'var(--danger)' }}>Required by Meta</span>
              </span>
            </div>
            <Input
              placeholder="e.g. order-12345 or user-profile-id"
              value={defaultButtonUrlParam}
              onChange={(e) => setDefaultButtonUrlParam(e.target.value)}
              helperText={`Suffix appended to base URL: ${dynamicUrlButton.url.replace(/\{\{([a-zA-Z0-9_-]+)\}\}/, defaultButtonUrlParam || '{{1}}')}`}
            />
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* Live WhatsApp Message Bubble Preview */}
      {/* ========================================================================= */}
      {currentTemplate && (
        <div className="broadcast-preview-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Eye size={16} style={{ color: 'var(--primary)' }} />
              <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                Live WhatsApp Dispatch Preview
              </span>
            </div>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Variables resolved with recipient #{activeRecipients.length > 0 ? '1' : 'sample'} data
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <div className="broadcast-bubble">
              {/* Header */}
              {templateHeaderComp && (
                <>
                  {templateHeaderComp.format === 'TEXT' && (
                    <div className="broadcast-bubble-header">
                      {livePreviewHeader || templateHeaderComp.text || 'Message Header'}
                    </div>
                  )}
                  {['IMAGE', 'VIDEO'].includes(templateHeaderComp.format || '') && (activeRecipients[0]?.headerMediaUrl || defaultHeaderMediaUrl) && (
                    <img
                      src={activeRecipients[0]?.headerMediaUrl || defaultHeaderMediaUrl}
                      alt="Broadcast Header"
                      className="broadcast-bubble-media"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                  )}
                  {templateHeaderComp.format === 'DOCUMENT' && (
                    <div style={{ fontSize: '12px', color: 'var(--primary)', fontWeight: 600 }}>
                      📄 Attached PDF Document
                    </div>
                  )}
                </>
              )}

              {/* Body */}
              <div className="broadcast-bubble-body">{livePreviewBody || 'No body text'}</div>

              {/* Carousel Cards Live Preview */}
              {isCarousel && carouselCards.length > 0 && (
                <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', padding: '8px 0', marginTop: '8px' }}>
                  {carouselCards.map((card, idx) => {
                    const cardImg = carouselCardMediaUrls[idx];
                    const cardBody = card.components?.find((c: any) => c.type === 'BODY')?.text || '';
                    return (
                      <div
                        key={idx}
                        style={{
                          minWidth: '160px',
                          maxWidth: '180px',
                          borderRadius: '8px',
                          overflow: 'hidden',
                          backgroundColor: 'var(--bg-surface)',
                          border: '1px solid var(--border)',
                          fontSize: '11px',
                          display: 'flex',
                          flexDirection: 'column'
                        }}
                      >
                        {cardImg && (
                          <img
                            src={cardImg}
                            alt={`Card ${idx + 1}`}
                            style={{ width: '100%', height: '90px', objectFit: 'cover' }}
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                        )}
                        <div style={{ padding: '8px', flex: 1, color: 'var(--text-primary)', fontSize: '11px', lineHeight: 1.4 }}>
                          {cardBody}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Footer */}
              {templateFooterComp?.text && (
                <div className="broadcast-bubble-footer">{templateFooterComp.text}</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* Step 2: Recipients Selection (Manual Entry or Excel/CSV Upload) */}
      {/* ========================================================================= */}
      <div className="card" style={{ padding: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: '24px',
                height: '24px',
                borderRadius: '50%',
                background: 'var(--primary)',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              2
            </div>
            <h3 style={{ fontSize: '15px', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
              Add Recipients ({activeRecipients.length} Ready)
            </h3>
          </div>

          {/* Mode Switcher Buttons */}
          {/* <div style={{ display: 'flex', gap: '6px', background: 'var(--bg-hover)', padding: '3px', borderRadius: '8px' }}>
            <button
              type="button"
              className={`broadcast-tab-btn ${recipientMode === 'MANUAL' ? 'active' : ''}`}
              onClick={() => setRecipientMode('MANUAL')}
              style={{ padding: '6px 12px', fontSize: '12px' }}
            >
              <Plus size={14} /> Manual Entry
            </button>
            <button
              type="button"
              className={`broadcast-tab-btn ${recipientMode === 'EXCEL' ? 'active' : ''}`}
              onClick={() => setRecipientMode('EXCEL')}
              style={{ padding: '6px 12px', fontSize: '12px' }}
            >
              <FileSpreadsheet size={14} /> Excel / CSV Upload
            </button>
          </div> */}
        </div>

        {/* ------------------------------------------------------------- */}
        {/* Sub-View A: Manual Recipient Entry */}
        {/* ------------------------------------------------------------- */}
        {recipientMode === 'MANUAL' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '12px',
                alignItems: 'flex-end',
                background: 'var(--bg-surface-elevated, var(--bg-surface))',
                padding: '16px',
                borderRadius: '10px',
                border: '1px solid var(--border)'
              }}
            >
              <div>
                <label style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  Phone Number (with Country Code) *
                </label>
                <Input
                  placeholder="e.g. 919876543210"
                  value={manualPhone}
                  onChange={(e) => setManualPhone(e.target.value)}
                />
              </div>

              <div>
                <label style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  Recipient Name (Optional)
                </label>
                <Input
                  placeholder="e.g. Karthik Raja"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                />
              </div>

              {/* Header Variable Input (If template header has variable) */}
              {hasHeaderVariables && (
                <div>
                  <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--primary)' }}>
                    Header Variable {'{{' + headerVariableKeys[0] + '}}'} *
                  </label>
                  <Input
                    placeholder="e.g. Karthik"
                    value={manualHeaderVar}
                    onChange={(e) => setManualHeaderVar(e.target.value)}
                  />
                </div>
              )}

              {/* Header Media URL Input (If template has media header) */}
              {hasMediaHeader && (
                <div>
                  <label style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Header Media URL (Optional)
                  </label>
                  <Input
                    placeholder="https://... (or uses default)"
                    value={manualHeaderMedia}
                    onChange={(e) => setManualHeaderMedia(e.target.value)}
                  />
                </div>
              )}

              {/* Dynamic Body Variables Inputs */}
              {bodyVariableKeys.map((vKey) => (
                <div key={vKey}>
                  <label style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Body Variable {'{{' + vKey + '}}'}
                  </label>
                  <Input
                    placeholder={`Value for {{${vKey}}}...`}
                    value={manualBodyVars[vKey] || ''}
                    onChange={(e) =>
                      setManualBodyVars((prev) => ({ ...prev, [vKey]: e.target.value }))
                    }
                  />
                </div>
              ))}

              <div>
                <Button
                  variant="primary"
                  icon={<Plus size={15} />}
                  onClick={handleAddManualRecipient}
                  style={{ width: '100%', height: '38px' }}
                >
                  Add Recipient
                </Button>
              </div>
            </div>

            {/* Manual List Table */}
            {manualList.length > 0 && (
              <div className="broadcast-table-container">
                <table className="broadcast-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Phone Number</th>
                      <th>Name</th>
                      {hasHeaderVariables && <th>Header Var</th>}
                      {hasMediaHeader && <th>Header Media</th>}
                      {bodyVariableKeys.map((k) => (
                        <th key={k}>Var {'{{' + k + '}}'}</th>
                      ))}
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {manualList.map((item, idx) => (
                      <tr key={idx}>
                        <td>{idx + 1}</td>
                        <td style={{ fontWeight: 600 }}>{item.phone}</td>
                        <td>{item.name || '-'}</td>
                        {hasHeaderVariables && (
                          <td style={{ color: 'var(--primary)', fontWeight: 600 }}>{item.headerText || '-'}</td>
                        )}
                        {hasMediaHeader && (
                          <td style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            {item.headerMediaUrl || defaultHeaderMediaUrl || '-'}
                          </td>
                        )}
                        {bodyVariableKeys.map((k) => (
                          <td key={k}>{item.variables?.[k] || '-'}</td>
                        ))}
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className="btn-icon"
                            onClick={() => handleRemoveManualRecipient(idx)}
                            title="Remove"
                            style={{ color: 'var(--danger)', background: 'transparent', border: 'none', cursor: 'pointer' }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* Sub-View B: Excel / CSV Bulk Upload & Column Mapper */}
        {/* ------------------------------------------------------------- */}
        {recipientMode === 'EXCEL' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Header info & Sample Download */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <span style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                Upload an Excel sheet (.xlsx, .xls) or CSV file with mobile numbers, header variables, and recipient data.
              </span>
              <Button
                variant="outline"
                size="sm"
                icon={<Download size={14} />}
                onClick={handleDownloadSampleExcel}
              >
                Download Sample Excel Template
              </Button>
            </div>

            {/* Drag & Drop Zone */}
            <div
              className={`broadcast-dropzone ${isDragging ? 'dragging' : ''}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => document.getElementById('excel-file-input')?.click()}
            >
              <input
                id="excel-file-input"
                type="file"
                accept=".xlsx, .xls, .csv"
                style={{ display: 'none' }}
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    processExcelFile(e.target.files[0]);
                  }
                }}
              />
              <div className="broadcast-dropzone-icon">
                <Upload size={24} />
              </div>
              <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text-primary)' }}>
                {excelFile ? excelFile.name : 'Click to Upload or Drag and Drop Excel/CSV File'}
              </div>
              <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                Supports .xlsx, .xls, .csv up to 10MB
              </span>
            </div>

            {/* Column Mapping Section */}
            {excelColumns.length > 0 && (
              <div className="broadcast-mapping-grid">
                {/* Phone Column Select */}
                <div className="broadcast-mapping-item">
                  <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Phone Number Column <span style={{ color: 'var(--danger)' }}>*</span>
                  </label>
                  <Dropdown
                    options={excelColumns.map((c) => ({ label: c, value: c }))}
                    value={phoneColumn}
                    onChange={(val) => setPhoneColumn(val || '')}
                    placeholder="Select Phone Column..."
                    clearable={false}
                  />
                </div>

                {/* Name Column Select */}
                <div className="broadcast-mapping-item">
                  <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Recipient Name Column (Optional)
                  </label>
                  <Dropdown
                    options={excelColumns.map((c) => ({ label: c, value: c }))}
                    value={nameColumn}
                    onChange={(val) => setNameColumn(val || '')}
                    placeholder="None (Skip Name)"
                  />
                </div>

                {/* Header Variable Column Mapping (If template has header variable) */}
                {hasHeaderVariables && (
                  <div className="broadcast-mapping-item">
                    <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--primary)' }}>
                      Map Header Variable {'{{' + headerVariableKeys[0] + '}}'} <span style={{ color: 'var(--danger)' }}>*</span>
                    </label>
                    <Dropdown
                      options={excelColumns.map((c) => ({ label: c, value: c }))}
                      value={headerVarColumn}
                      onChange={(val) => setHeaderVarColumn(val || '')}
                      placeholder="Select Header Variable Column..."
                    />
                  </div>
                )}

                {/* Header Media Column Mapping (If template has media header) */}
                {hasMediaHeader && (
                  <div className="broadcast-mapping-item">
                    <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                      Map Header Media URL Column (Optional)
                    </label>
                    <Dropdown
                      options={excelColumns.map((c) => ({ label: c, value: c }))}
                      value={headerMediaColumn}
                      onChange={(val) => setHeaderMediaColumn(val || '')}
                      placeholder="None (Use Default Media URL)"
                    />
                  </div>
                )}

                {/* Detected Body Variables Mappings */}
                {bodyVariableKeys.map((vKey) => (
                  <div key={vKey} className="broadcast-mapping-item">
                    <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                      Map Body Variable {'{{' + vKey + '}}'}
                    </label>
                    <Dropdown
                      options={excelColumns.map((c) => ({ label: c, value: c }))}
                      value={varColumnMappings[vKey] || null}
                      onChange={(val) =>
                        setVarColumnMappings((prev) => ({ ...prev, [vKey]: val || '' }))
                      }
                      placeholder={`Map column to {{${vKey}}}...`}
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Parsed Recipients Preview Table */}
            {parsedExcelRecipients.length > 0 && (
              <div style={{ marginTop: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Preview Uploaded Contacts ({parsedExcelRecipients.length} rows detected)
                  </span>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <Badge variant="success" size="sm">
                      {activeRecipients.length} Valid
                    </Badge>
                    {invalidRecipientCount > 0 && (
                      <Badge variant="danger" size="sm">
                        {invalidRecipientCount} Invalid
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="broadcast-table-container" style={{ maxHeight: '280px' }}>
                  <table className="broadcast-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Status</th>
                        <th>Phone</th>
                        <th>Name</th>
                        {hasHeaderVariables && <th>Header Var</th>}
                        {hasMediaHeader && <th>Header Media</th>}
                        {bodyVariableKeys.map((k) => (
                          <th key={k}>Var {'{{' + k + '}}'}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {parsedExcelRecipients.slice(0, 30).map((r, idx) => (
                        <tr key={idx}>
                          <td>{idx + 1}</td>
                          <td>
                            {r.isValid ? (
                              <span style={{ color: 'var(--success)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: 600 }}>
                                <CheckCircle2 size={13} /> Valid
                              </span>
                            ) : (
                              <span style={{ color: 'var(--danger)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: 600 }} title={r.validationError}>
                                <AlertCircle size={13} /> Invalid
                              </span>
                            )}
                          </td>
                          <td style={{ fontWeight: 600 }}>{r.phone}</td>
                          <td>{r.name || '-'}</td>
                          {hasHeaderVariables && (
                            <td style={{ color: 'var(--primary)', fontWeight: 600 }}>{r.headerText || '-'}</td>
                          )}
                          {hasMediaHeader && (
                            <td style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                              {r.headerMediaUrl || defaultHeaderMediaUrl || '-'}
                            </td>
                          )}
                          {bodyVariableKeys.map((k) => (
                            <td key={k}>{r.variables?.[k] || '-'}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {parsedExcelRecipients.length > 30 && (
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center', marginTop: '6px' }}>
                    Showing first 30 of {parsedExcelRecipients.length} records.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* Bottom Dispatch Action Bar */}
      {/* ========================================================================= */}
      <div
        className="card"
        style={{
          padding: '16px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          background: 'var(--bg-surface)'
        }}
      >
        <div>
          <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>
            Ready to Dispatch Broadcast
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {activeRecipients.length} valid recipients selected • Template: {currentTemplate?.name || 'None'}
          </div>
        </div>

        <Button
          variant="primary"
          size="lg"
          icon={<Send size={16} />}
          onClick={handleLaunchBroadcast}
          disabled={dispatching || activeRecipients.length === 0 || !currentTemplate}
          loading={dispatching}
        >
          {dispatching
            ? `Dispatching (${dispatchProgress.current}/${dispatchProgress.total})...`
            : `Send WhatsApp Broadcast (${activeRecipients.length})`}
        </Button>
      </div>
    </div>
  );
};
