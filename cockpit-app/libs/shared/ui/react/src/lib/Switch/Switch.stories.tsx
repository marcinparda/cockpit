import type { Meta, StoryObj } from '@storybook/react-vite';
import { Switch } from './Switch';

const meta = {
  component: Switch,
  title: 'Switch',
  args: { 'aria-label': 'Sound', onCheckedChange: () => undefined },
} satisfies Meta<typeof Switch>;
export default meta;

type Story = StoryObj<typeof Switch>;

export const On: Story = { args: { checked: true } };
export const Off: Story = { args: { checked: false } };
