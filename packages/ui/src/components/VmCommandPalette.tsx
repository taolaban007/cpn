import React, { useEffect, useState } from 'react';
import { Modal, Tag } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { Command } from 'cmdk';
import { VANMINH_COLORS, VM_SPACING } from '../theme/vanMinhTheme';

export interface VmCommandItem {
  id: string;
  label: string;
  group: string;
  keywords?: string;
  shortcut?: string;
  icon?: React.ReactNode;
  onSelect: () => void;
}

export interface VmCommandPaletteProps {
  items: VmCommandItem[];
  placeholder?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function VmCommandPalette({
  items,
  placeholder = 'Tìm nhanh chức năng, báo cáo, kiểm kê kho... (Ctrl + K)',
  open: controlledOpen,
  onOpenChange,
}: VmCommandPaletteProps): React.JSX.Element {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;

  const setOpen = (next: boolean) => {
    setInternalOpen(next);
    onOpenChange?.(next);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!isOpen);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const groups = Array.from(new Set(items.map((item) => item.group)));

  return (
    <Modal
      open={isOpen}
      onCancel={() => setOpen(false)}
      footer={null}
      closable={false}
      width={580}
      styles={{ body: { padding: 0 } }}
      centered
    >
      <Command
        label="Bưu Chính Văn Minh Command Palette"
        style={{
          fontFamily: "'Inter', 'Be Vietnam Pro', -apple-system, sans-serif",
          borderRadius: 12,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: VM_SPACING.tight,
            padding: `${VM_SPACING.standard}px ${VM_SPACING.standard}px`,
            borderBottom: `1px solid ${VANMINH_COLORS.border}`,
          }}
        >
          <SearchOutlined style={{ color: VANMINH_COLORS.primary, fontSize: 16 }} />
          <Command.Input
            autoFocus
            placeholder={placeholder}
            style={{
              width: '100%',
              border: 'none',
              outline: 'none',
              fontSize: 14.5,
              color: VANMINH_COLORS.textPrimary,
              background: 'transparent',
            }}
          />
          <Tag style={{ margin: 0, fontSize: 11, color: VANMINH_COLORS.textMuted }}>ESC</Tag>
        </div>

        <Command.List
          style={{
            maxHeight: 380,
            overflowY: 'auto',
            padding: VM_SPACING.tight,
          }}
        >
          <Command.Empty
            style={{
              padding: VM_SPACING.wide,
              textAlign: 'center',
              color: VANMINH_COLORS.textMuted,
              fontSize: 13.5,
            }}
          >
            Không tìm thấy chức năng phù hợp.
          </Command.Empty>

          {groups.map((group) => (
            <Command.Group
              key={group}
              heading={group}
              style={{
                marginBottom: VM_SPACING.tight,
              }}
            >
              {items
                .filter((i) => i.group === group)
                .map((item) => (
                  <Command.Item
                    key={item.id}
                    value={`${item.label} ${item.group} ${item.keywords || ''}`}
                    onSelect={() => {
                      setOpen(false);
                      item.onSelect();
                    }}
                    className="vm-cmdk-item"
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: VM_SPACING.tight }}>
                      {item.icon && <span style={{ color: VANMINH_COLORS.primary }}>{item.icon}</span>}
                      <span>{item.label}</span>
                    </span>
                    {item.shortcut && <Tag style={{ margin: 0, fontSize: 11 }}>{item.shortcut}</Tag>}
                  </Command.Item>
                ))}
            </Command.Group>
          ))}
        </Command.List>
      </Command>
    </Modal>
  );
}
