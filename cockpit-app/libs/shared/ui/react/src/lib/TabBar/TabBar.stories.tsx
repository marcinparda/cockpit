import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { TabBar, TabPanel, type TabBarItem } from './TabBar';

const TABS: readonly TabBarItem<string>[] = [
  { id: 'header', label: 'Header' },
  { id: 'summary', label: 'Summary' },
  { id: 'skills', label: 'Skills' },
];

function Demo() {
  const [value, setValue] = useState('header');
  return (
    <div>
      <TabBar idBase="demo" tabs={TABS} value={value} onChange={setValue} />
      <TabPanel idBase="demo" value={value} className="p-4">
        {TABS.find((tab) => tab.id === value)?.label} panel
      </TabPanel>
    </div>
  );
}

const meta = {
  component: Demo,
  title: 'TabBar',
} satisfies Meta<typeof Demo>;
export default meta;

type Story = StoryObj<typeof Demo>;

export const Default: Story = {};
