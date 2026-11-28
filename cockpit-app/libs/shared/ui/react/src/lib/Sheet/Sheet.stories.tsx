import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../Button/Button';
import { Input } from '../Input/Input';
import { Label } from '../Label/Label';
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from './Sheet';

const meta = {
  component: SheetContent,
  title: 'Sheet',
} satisfies Meta<typeof SheetContent>;
export default meta;

type Story = StoryObj<typeof SheetContent>;

function BottomSheetDemo(args: React.ComponentProps<typeof SheetContent>) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open sheet</Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent {...args} className="h-[50vh] p-6">
          <SheetHeader>
            <SheetTitle>Add Habit</SheetTitle>
          </SheetHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="sheet-name">Name</Label>
            <Input id="sheet-name" placeholder="e.g. Morning run" />
          </div>
          <SheetFooter>
            <Button onClick={() => setOpen(false)}>Save</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}

export const Bottom: Story = {
  render: (args) => <BottomSheetDemo {...args} />,
};
