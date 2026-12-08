import { useState } from 'preact/hooks'
import type { ComponentChildren, JSX } from 'preact'
import { Button } from '@cascivo/components/button'
import { Input } from '@cascivo/components/input'
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@cascivo/components/card'
import { Badge } from '@cascivo/components/badge'
import { Logo } from '@cascivo/components/brand/logo'
import { Modal } from '@cascivo/components/modal'
import { Spinner } from '@cascivo/components/spinner'
import { Separator } from '@cascivo/components/separator'
import { Alert } from '@cascivo/components/alert'
import { AlertList } from '@cascivo/components/alert-list'
import { AlertCounter } from '@cascivo/components/alert-counter'
import { BrightnessControl } from '@cascivo/components/brightness-control'
import { Avatar } from '@cascivo/components/avatar'
import { Textarea } from '@cascivo/components/textarea'
import { Select } from '@cascivo/components/select'
import { Checkbox } from '@cascivo/components/checkbox'
import { Radio, RadioGroup } from '@cascivo/components/radio'
import { Toggle } from '@cascivo/components/toggle'
import { Slider } from '@cascivo/components/slider'
import { Tooltip } from '@cascivo/components/tooltip'
import { Dropdown } from '@cascivo/components/dropdown'
import { ToastProvider, useToast } from '@cascivo/components/toast'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@cascivo/components/tabs'
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from '@cascivo/components/accordion'
import { Kbd } from '@cascivo/components/kbd'
import { Link } from '@cascivo/components/link'
import { Breadcrumb } from '@cascivo/components/breadcrumb'
import { SideNav } from '@cascivo/components/side-nav'
import { Pagination } from '@cascivo/components/pagination'
import { ProgressIndicator } from '@cascivo/components/progress-indicator'
import { Tag } from '@cascivo/components/tag'
import { Skeleton } from '@cascivo/components/skeleton'
import { ProgressBar } from '@cascivo/components/progress-bar'
import { EmptyState } from '@cascivo/components/empty-state'
import { OverflowMenu } from '@cascivo/components/overflow-menu'
import { NumberInput } from '@cascivo/components/number-input'
import { DataTable, type Column } from '@cascivo/components/data-table'
import { CommandMenu, type CommandGroup, type CommandScope } from '@cascivo/components/command-menu'
import { Form, useForm } from '@cascivo/components/form'
import { Combobox } from '@cascivo/components/combobox'
import { TimePicker } from '@cascivo/components/time-picker'
import { DatePicker } from '@cascivo/components/date-picker'
import { FileUploader, type UploaderFile } from '@cascivo/components/file-uploader'
import { Popover, PopoverContent, PopoverTrigger } from '@cascivo/components/popover'
import { Menu, MenuItem, MenuSeparator, MenuTrigger } from '@cascivo/components/menu'
import { AlertDialog } from '@cascivo/components/alert-dialog'
import { Sheet } from '@cascivo/components/sheet'
import { ActionSheet } from '@cascivo/components/action-sheet'
import { AppShell } from '@cascivo/components/app-shell'
import { BottomSheet } from '@cascivo/components/bottom-sheet'
import { Comparison } from '@cascivo/components/comparison'
import { Drawer } from '@cascivo/components/drawer'
import { Fab } from '@cascivo/components/fab'
import { Header } from '@cascivo/components/header'
import { Image } from '@cascivo/components/image'
import { Menubar } from '@cascivo/components/menubar'
import { NavigationMenu } from '@cascivo/components/navigation-menu'
import { PullToRefresh } from '@cascivo/components/pull-to-refresh'
import { Resizable } from '@cascivo/components/resizable'
import { SkipNavLink, SkipNavTarget } from '@cascivo/components/skip-nav'
import { SwipeItem } from '@cascivo/components/swipe-item'
import { VisuallyHidden } from '@cascivo/components/visually-hidden'
import { ContextMenu, ContextMenuItem } from '@cascivo/components/context-menu'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@cascivo/components/hover-card'
import { PasswordInput } from '@cascivo/components/password-input'
import { MultiSelect } from '@cascivo/components/multi-select'
import { TagsInput } from '@cascivo/components/tags-input'
import { OtpInput } from '@cascivo/components/otp-input'
import { SegmentedControl } from '@cascivo/components/segmented-control'
import { InputGroup, ButtonGroup, InputGroupAddon } from '@cascivo/components/input-group'
import { RatingGroup } from '@cascivo/components/rating-group'
import { ShellHeader } from '@cascivo/components/shell-header'
import { HeaderPanel } from '@cascivo/components/header-panel'
import { Switcher } from '@cascivo/components/switcher'
import { Editable } from '@cascivo/components/editable'
import { RadioCard, RadioCardGroup } from '@cascivo/components/radio-card'
import { CheckboxCard } from '@cascivo/components/checkbox-card'
import {
  Home,
  BarChart,
  Settings,
  Users,
  Server,
  Grid,
  Edit,
  Plus,
  Search as SearchIcon,
  Folder,
  Zap,
} from '@cascivo/icons'
import { Blockquote } from '@cascivo/components/blockquote'
import { Code } from '@cascivo/components/code'
import { CodeSnippet } from '@cascivo/components/code-snippet'
import { Heading } from '@cascivo/components/heading'
import { Text } from '@cascivo/components/text'
import { Prose } from '@cascivo/components/prose'
import { Label } from '@cascivo/components/label'
import { IconButton } from '@cascivo/components/icon-button'
import { Status } from '@cascivo/components/status'
import { Stat } from '@cascivo/components/stat'
import { Notification } from '@cascivo/components/notification'
import { Item } from '@cascivo/components/item'
import { List, ListItem } from '@cascivo/components/list'
import { ContainedList, ContainedListItem } from '@cascivo/components/contained-list'
import { DataList } from '@cascivo/components/data-list'
import { StructuredList } from '@cascivo/components/structured-list'
import { NativeSelect } from '@cascivo/components/native-select'
import { Search } from '@cascivo/components/search'
import { Field } from '@cascivo/components/field'
import { InlineLoading } from '@cascivo/components/inline-loading'
import { AiBadge } from '@cascivo/components/ai-badge'
import { AiDisclaimer } from '@cascivo/components/ai-disclaimer'
import { InlineCitation } from '@cascivo/components/inline-citation'
import { Sources } from '@cascivo/components/sources'
import { ContextMeter } from '@cascivo/components/context-meter'
import { MessageActions } from '@cascivo/components/message-actions'
import { PromptSuggestions } from '@cascivo/components/prompt-suggestions'
import { StreamingText } from '@cascivo/components/streaming-text'
import { Terminal } from '@cascivo/components/terminal'
import { AiStatus } from '@cascivo/components/ai-status'
import { ChainOfThought } from '@cascivo/components/chain-of-thought'
import { ToolCall } from '@cascivo/components/tool-call'
import { Reasoning } from '@cascivo/components/reasoning'
import { ShimmerText } from '@cascivo/components/shimmer-text'
import { TypingIndicator } from '@cascivo/components/typing-indicator'
import { CopyButton } from '@cascivo/components/copy-button'
import { ShareMenu } from '@cascivo/components/share-menu'
import { Progress } from '@cascivo/components/progress'
import { ProgressCircle } from '@cascivo/components/progress-circle'
import { RadialProgress } from '@cascivo/components/radial-progress'
import { ChatBubble } from '@cascivo/components/chat-bubble'
import { Steps } from '@cascivo/components/steps'
import { Filter } from '@cascivo/components/filter'
import { Timeline } from '@cascivo/components/timeline'
import { Tile } from '@cascivo/components/tile'
import { MenuButton } from '@cascivo/components/menu-button'
import { ButtonGroup as StandaloneButtonGroup } from '@cascivo/components/button-group'
import { Calendar } from '@cascivo/components/calendar'
import { Carousel } from '@cascivo/components/carousel'
import { Collapsible } from '@cascivo/components/collapsible'
import { ColorPicker } from '@cascivo/components/color-picker'
import { DateRangePicker } from '@cascivo/components/date-range-picker'
import { Swap } from '@cascivo/components/swap'
import { ToggleGroup } from '@cascivo/components/toggle-group'
import { TreeView } from '@cascivo/components/tree-view'
import { AvatarGroup } from '@cascivo/components/avatar-group'
import { User } from '@cascivo/components/user'
import { QrCode } from '@cascivo/components/qr-code'
import { RelativeTime } from '@cascivo/components/relative-time'
import { Toggletip } from '@cascivo/components/toggletip'
import { AspectRatio } from '@cascivo/components/aspect-ratio'
import { Stack } from '@cascivo/components/stack'
import { Join } from '@cascivo/components/join'
import { Indicator } from '@cascivo/components/indicator'
import { ScrollArea } from '@cascivo/components/scroll-area'
import { LargeTitleHeader } from '@cascivo/components/large-title-header'
import { InfiniteScroll } from '@cascivo/components/infinite-scroll'
import { ReorderList, type ReorderItem } from '@cascivo/components/reorder-list'
import { VirtualList } from '@cascivo/components/virtual-list'
import { WheelPicker } from '@cascivo/components/wheel-picker'
import { LogViewer } from '@cascivo/components/log-viewer'
import { Toc } from '@cascivo/components/toc'
import { Info } from '@cascivo/icons'

function Row({ children }: { children: ComponentChildren }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
      {children}
    </div>
  )
}

function Col({ children }: { children: ComponentChildren }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxWidth: '24rem' }}>
      {children}
    </div>
  )
}

interface DemoRow {
  id: string
  name: string
  role: string
  status: string
}

const demoRows: DemoRow[] = [
  { id: '1', name: 'Alice Chen', role: 'Engineer', status: 'Active' },
  { id: '2', name: 'Bob Smith', role: 'Designer', status: 'Active' },
  { id: '3', name: 'Carol Davis', role: 'PM', status: 'Away' },
  { id: '4', name: 'Dan Wilson', role: 'Engineer', status: 'Active' },
  { id: '5', name: 'Eve Johnson', role: 'QA', status: 'Inactive' },
  { id: '6', name: 'Frank Lee', role: 'DevOps', status: 'Active' },
  { id: '7', name: 'Grace Kim', role: 'Designer', status: 'Active' },
  { id: '8', name: 'Henry Brown', role: 'Engineer', status: 'Away' },
]

const demoColumns: Column<DemoRow>[] = [
  { key: 'name', header: 'Name', sortable: true },
  { key: 'role', header: 'Role', sortable: true },
  { key: 'status', header: 'Status' },
]

function DataTableDemo() {
  const [selected, setSelected] = useState<string[]>([])
  return (
    <DataTable
      columns={demoColumns}
      rows={demoRows}
      getRowId={(r) => r.id}
      searchable
      selection={{ mode: 'multi', selected, onChange: setSelected }}
      pagination={{ pageSize: 5 }}
      zebra
      title="Team members"
      description="8 members"
    />
  )
}

const commandScopes: CommandScope[] = [
  { id: 'projects', label: 'Projects', prefix: 'p' },
  { id: 'workspaces', label: 'Workspaces', prefix: 'w' },
  { id: 'users', label: 'Users', prefix: 'u' },
  { id: 'commands', label: 'Commands', prefix: '>' },
]

function buildCommandGroups(run: (message: string) => void): CommandGroup[] {
  const openActions = (name: string) => [
    { id: `open-${name}`, label: 'Open', shortcut: ['↵'], onSelect: () => run(`Opened ${name}`) },
    {
      id: `tab-${name}`,
      label: 'New tab',
      shortcut: ['⌘', '↵'],
      onSelect: () => run(`Opened ${name} in a new tab`),
    },
  ]
  return [
    {
      heading: 'Projects',
      scope: 'projects',
      items: [
        {
          id: 'web-dashboard',
          label: 'web-dashboard',
          description: 'production · Next.js · prj_9f21a04',
          icon: <Folder size={16} />,
          keywords: ['frontend', 'app'],
          status: { label: 'Live', tone: 'healthy' },
          actions: openActions('web-dashboard'),
        },
        {
          id: 'mobile-api',
          label: 'mobile-api',
          description: 'production · Node.js · prj_a1b2c3d4',
          icon: <Folder size={16} />,
          keywords: ['backend', 'service'],
          status: { label: 'Live', tone: 'healthy' },
          actions: openActions('mobile-api'),
        },
        {
          id: 'marketing-site',
          label: 'marketing-site',
          description: 'preview · Astro · prj_e5f6a7b8',
          icon: <Folder size={16} />,
          keywords: ['landing'],
          status: { label: 'Building', tone: 'degraded' },
          actions: openActions('marketing-site'),
        },
        {
          id: 'design-system',
          label: 'design-system',
          description: 'archived · Storybook · prj_b7c8d9e0',
          icon: <Folder size={16} />,
          keywords: ['components', 'ui'],
          status: { label: 'Archived', tone: 'neutral' },
          actions: openActions('design-system'),
        },
      ],
    },
    {
      heading: 'Workspaces',
      scope: 'workspaces',
      items: [
        {
          id: 'acme',
          label: 'Acme Inc',
          description: 'Pro plan · 12 projects · 148 members',
          icon: <Grid size={16} />,
          status: { label: 'Active', tone: 'healthy' },
          actions: openActions('Acme Inc'),
        },
        {
          id: 'globex',
          label: 'Globex',
          description: 'Pro plan · 8 projects · 96 members',
          icon: <Grid size={16} />,
          actions: openActions('Globex'),
        },
        {
          id: 'initech',
          label: 'Initech',
          description: 'Free plan · 1 project · 4 members',
          icon: <Grid size={16} />,
          actions: openActions('Initech'),
        },
      ],
    },
    {
      heading: 'Users',
      scope: 'users',
      items: [
        {
          id: 'ada',
          label: 'Ada Lovelace',
          description: 'ada@acme.io · Admin',
          icon: <Users size={16} />,
          actions: openActions("Ada Lovelace's profile"),
        },
        {
          id: 'alan',
          label: 'Alan Turing',
          description: 'alan@acme.io · Developer',
          icon: <Users size={16} />,
          actions: openActions("Alan Turing's profile"),
        },
      ],
    },
    {
      heading: 'Actions',
      scope: 'commands',
      items: [
        {
          id: 'create-project',
          label: 'Create project…',
          description: 'Start from a template',
          icon: <Plus size={16} />,
          shortcut: ['C'],
          onSelect: () => run('Started: create project'),
        },
        {
          id: 'invite',
          label: 'Invite member…',
          icon: <Users size={16} />,
          onSelect: () => run('Started: invite member'),
        },
        {
          id: 'deploy',
          label: 'Deploy latest to production',
          icon: <Zap size={16} />,
          onSelect: () => run('Deployed latest to production'),
        },
      ],
    },
    {
      // Unscoped: stays visible under every scope as contextual navigation.
      heading: 'Navigation',
      items: [
        {
          id: 'overview',
          label: 'Go to Overview',
          icon: <Home size={16} />,
          shortcut: ['G', 'H'],
          onSelect: () => run('Navigated to Overview'),
        },
        {
          id: 'settings',
          label: 'Open settings',
          icon: <Settings size={16} />,
          page: {
            placeholder: 'Search settings…',
            groups: [
              {
                heading: 'Settings',
                items: [
                  {
                    id: 'theme',
                    label: 'Change theme',
                    icon: <Settings size={16} />,
                    onSelect: () => run('Opened theme settings'),
                  },
                  {
                    id: 'usage',
                    label: 'Usage & billing',
                    icon: <BarChart size={16} />,
                    onSelect: () => run('Opened usage & billing'),
                  },
                ],
              },
            ],
          },
        },
      ],
    },
  ]
}

/** Polished search-field-style trigger — the recommended way to invoke the palette. */
function CommandTrigger({ onClick }: { onClick: () => void }) {
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const active = hover || focus
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      aria-keyshortcuts="Meta+K Control+K"
      aria-label="Open command palette"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.625rem',
        inlineSize: 'min(24rem, 100%)',
        minBlockSize: '2.75rem',
        paddingInline: '0.75rem',
        border: `1px solid ${active ? 'var(--cascivo-color-border-strong)' : 'var(--cascivo-color-border)'}`,
        borderRadius: 'var(--cascivo-radius-lg)',
        background: 'var(--cascivo-color-surface)',
        color: 'var(--cascivo-color-text-muted)',
        font: 'inherit',
        fontSize: 'var(--cascivo-text-sm)',
        cursor: 'pointer',
        boxShadow: focus
          ? '0 0 0 3px var(--cascivo-color-accent-muted)'
          : 'var(--cascivo-shadow-sm)',
        transition: 'border-color 120ms ease, box-shadow 120ms ease',
        outline: 'none',
      }}
    >
      <SearchIcon
        size={16}
        aria-hidden
        style={{ flexShrink: 0, color: 'var(--cascivo-color-text-subtle)' }}
      />
      <span
        style={{
          flex: 1,
          textAlign: 'start',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        Search projects, workspaces, commands…
      </span>
      <span style={{ display: 'inline-flex', gap: '0.25rem', flexShrink: 0 }}>
        <Kbd size="sm">⌘</Kbd>
        <Kbd size="sm">K</Kbd>
      </span>
    </button>
  )
}

function CommandMenuDemo() {
  const [open, setOpen] = useState(false)
  const [last, setLast] = useState<string | null>(null)
  const groups = buildCommandGroups(setLast)
  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', alignItems: 'flex-start' }}
    >
      <CommandTrigger onClick={() => setOpen(true)} />
      <span
        style={{ fontSize: 'var(--cascivo-text-sm)', color: 'var(--cascivo-color-text-muted)' }}
      >
        {last ? (
          <>
            Last action: <strong style={{ color: 'var(--cascivo-color-text)' }}>{last}</strong>
          </>
        ) : (
          <>
            Try <code>p:</code> for projects, <code>&gt;</code> for commands, or{' '}
            <Kbd size="sm">Tab</Kbd> to switch scope.
          </>
        )}
      </span>
      <CommandMenu
        open={open}
        onOpenChange={setOpen}
        groups={groups}
        scopes={commandScopes}
        hotkey={false}
        label="Workspace command palette"
        placeholder="Search… (try p:name, w:name, u:name, > for commands)"
      />
    </div>
  )
}

function FormDemo() {
  const form = useForm<{ email: string; name: string }>({
    initialValues: { email: '', name: '' },
    validate: (v) => {
      const errs: { email?: string; name?: string } = {}
      if (!v.name) errs.name = 'Name is required'
      if (!v.email.includes('@')) errs.email = 'Enter a valid email'
      return errs
    },
  })
  const name = form.field('name')
  const email = form.field('email')
  return (
    <Col>
      <Form form={form} onValid={() => {}}>
        <Input
          label="Name"
          value={name.value}
          onChange={(e) => name.onChange((e.currentTarget as HTMLInputElement).value)}
          onBlur={name.onBlur}
          {...(name.error ? { error: name.error } : {})}
        />
        <Input
          label="Email"
          type="email"
          value={email.value}
          onChange={(e) => email.onChange((e.currentTarget as HTMLInputElement).value)}
          onBlur={email.onBlur}
          {...(email.error ? { error: email.error } : {})}
        />
        <button type="submit">Submit</button>
      </Form>
    </Col>
  )
}

function PaginationDemo() {
  const [page, setPage] = useState(1)
  return <Pagination page={page} pageSize={25} totalItems={103} onPageChange={setPage} />
}

function NumberInputDemo() {
  const [val, setVal] = useState<number | null>(42)
  return (
    <Col>
      <NumberInput label="Quantity" value={val} onValueChange={setVal} min={0} max={100} />
      <NumberInput label="Price" defaultValue={9.99} step={0.01} precision={2} hint="USD" />
      <NumberInput label="Disabled" defaultValue={5} disabled />
    </Col>
  )
}

function SideNavDemo() {
  return (
    <div style={{ height: '280px', display: 'flex', gap: '1rem' }}>
      <SideNav
        items={[
          { label: 'Home', href: '#', icon: <Home size={16} />, active: true },
          { label: 'Analytics', href: '#', icon: <BarChart size={16} /> },
          {
            label: 'Resources',
            icon: <Server size={16} />,
            items: [
              { label: 'Databases', href: '#' },
              { label: 'Servers', href: '#' },
            ],
          },
          { label: 'Users', href: '#', icon: <Users size={16} /> },
          {
            label: 'Settings',
            icon: <Settings size={16} />,
            items: [
              { label: 'General', href: '#' },
              { label: 'Security', href: '#' },
            ],
          },
        ]}
      />
      <SideNav
        collapsed
        items={[
          { label: 'Home', href: '#', icon: <Home size={16} />, active: true },
          { label: 'Analytics', href: '#', icon: <BarChart size={16} /> },
          { label: 'Users', href: '#', icon: <Users size={16} /> },
          { label: 'Ungrouped', href: '#' },
        ]}
      />
    </div>
  )
}

function ModalDemo() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open modal</Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Confirm action"
        description="This action cannot be undone."
      >
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={() => setOpen(false)}>
            Delete
          </Button>
        </div>
      </Modal>
    </>
  )
}

function ToggleDemo() {
  const [on, setOn] = useState(true)
  return (
    <Row>
      <Toggle label="Dark mode" checked={on} onValueChange={setOn} />
      <Toggle label="Compact" size="sm" defaultChecked />
    </Row>
  )
}

function ToastInner() {
  const { toast } = useToast()
  return (
    <Button
      variant="secondary"
      onClick={() =>
        toast({ title: 'Saved', description: 'Your changes are safe.', variant: 'success' })
      }
    >
      Show toast
    </Button>
  )
}

function ToastDemo() {
  return (
    <ToastProvider>
      <ToastInner />
    </ToastProvider>
  )
}

function ButtonGroupDemo() {
  return (
    <Col>
      <StandaloneButtonGroup roving>
        <Button variant="secondary">Bold</Button>
        <Button variant="secondary">Italic</Button>
        <Button variant="secondary">Underline</Button>
      </StandaloneButtonGroup>
      <StandaloneButtonGroup orientation="vertical">
        <Button variant="secondary">Option A</Button>
        <Button variant="secondary">Option B</Button>
        <Button variant="secondary">Option C</Button>
      </StandaloneButtonGroup>
    </Col>
  )
}

function CalendarDemo() {
  const [date, setDate] = useState<Date | null>(null)
  return (
    <Col>
      <Calendar value={date} onValueChange={setDate} />
    </Col>
  )
}

function CarouselDemo() {
  const [index, setIndex] = useState(0)
  return (
    <Carousel
      slides={[
        <div
          style={{
            padding: '2rem',
            textAlign: 'center',
            background: 'var(--cascivo-color-bg-subtle)',
            borderRadius: 'var(--cascivo-radius-md)',
          }}
        >
          Slide 1 of 3
        </div>,
        <div
          style={{
            padding: '2rem',
            textAlign: 'center',
            background: 'var(--cascivo-color-bg-subtle)',
            borderRadius: 'var(--cascivo-radius-md)',
          }}
        >
          Slide 2 of 3
        </div>,
        <div
          style={{
            padding: '2rem',
            textAlign: 'center',
            background: 'var(--cascivo-color-bg-subtle)',
            borderRadius: 'var(--cascivo-radius-md)',
          }}
        >
          Slide 3 of 3
        </div>,
      ]}
      index={index}
      onIndexChange={setIndex}
      loop
    />
  )
}

function CollapsibleDemo() {
  return (
    <Col>
      <Collapsible trigger="Advanced options" defaultOpen>
        <Col>
          <Input label="Custom endpoint" placeholder="https://api.example.com" />
          <Toggle label="Enable debug logging" />
        </Col>
      </Collapsible>
    </Col>
  )
}

function ColorPickerDemo() {
  const [color, setColor] = useState('#3b82f6')
  return (
    <ColorPicker
      value={color}
      onValueChange={setColor}
      label="Brand color"
      presets={['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6']}
    />
  )
}

function DateRangePickerDemo() {
  const [range, setRange] = useState<{ start: Date; end: Date } | null>(null)
  return (
    <Col>
      <DateRangePicker value={range} onValueChange={setRange} placeholder="Select date range" />
    </Col>
  )
}

function SwapDemo() {
  const [checked, setChecked] = useState(false)
  return (
    <Row>
      <Swap checked={checked} onValueChange={setChecked} on="Light" off="Dark" mode="rotate" />
      <span
        style={{ fontSize: 'var(--cascivo-text-sm)', color: 'var(--cascivo-color-text-subtle)' }}
      >
        {checked ? 'Light mode' : 'Dark mode'}
      </span>
    </Row>
  )
}

function ToggleGroupDemo() {
  const [value, setValue] = useState<string>('week')
  return (
    <Col>
      <ToggleGroup
        type="single"
        value={value}
        onValueChange={(v) => {
          if (typeof v === 'string') setValue(v)
        }}
        items={[
          { value: 'day', label: 'Day' },
          { value: 'week', label: 'Week' },
          { value: 'month', label: 'Month' },
        ]}
      />
    </Col>
  )
}

function TreeViewDemo() {
  return (
    <TreeView
      items={[
        {
          id: 'src',
          label: 'src',
          children: [
            {
              id: 'components',
              label: 'components',
              children: [
                { id: 'button', label: 'button.tsx' },
                { id: 'input', label: 'input.tsx' },
              ],
            },
            { id: 'main', label: 'main.tsx' },
          ],
        },
      ]}
      defaultExpanded={['src', 'components']}
    />
  )
}

// Fixed timestamps keep the render deterministic (no Date.now at module load).
const SAMPLE_ALERTS = [
  { id: 'a1', severity: 'critical', title: 'Engine overheat', raisedAt: 3000 },
  { id: 'a2', severity: 'high', title: 'Fuel pressure low', raisedAt: 2000 },
  { id: 'a3', severity: 'medium', title: 'GPS drift', raisedAt: 1000, acknowledged: true },
  { id: 'a4', severity: 'low', title: 'Bilge pump cycled', raisedAt: 500 },
] as const

export const demos: Record<string, () => JSX.Element> = {
  'brand/logo': () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '2rem' }}>
        <Logo variant="mark" />
        <Logo variant="mark-accent" />
        <Logo variant="nav" />
      </div>
      <Logo variant="horizontal" />
      <Logo variant="stacked" size={48} />
    </div>
  ),
  'avatar-group': () => (
    <AvatarGroup max={3} total={5}>
      <Avatar fallback="AC" />
      <Avatar fallback="BS" />
      <Avatar fallback="CD" />
      <Avatar fallback="DW" />
    </AvatarGroup>
  ),
  user: () => <User name="Jane Doe" description="jane@acme.com" avatarProps={{ fallback: 'JD' }} />,
  'qr-code': () => <QrCode value="https://cascivo.com" size={120} />,
  'relative-time': () => <RelativeTime date={Date.now() - 3600_000} />,
  toggletip: () => (
    <Toggletip trigger={<Info />}>Your password must contain at least 12 characters.</Toggletip>
  ),
  'aspect-ratio': () => (
    <div style={{ maxWidth: '20rem', width: '100%' }}>
      <AspectRatio ratio={16 / 9}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            blockSize: '100%',
            fontFamily: 'var(--cascivo-font-mono)',
            color: 'var(--cascivo-color-text-subtle)',
            background: 'var(--cascivo-color-surface-raised)',
            border: '1px solid var(--cascivo-color-border)',
            borderRadius: 'var(--cascivo-radius-md)',
          }}
        >
          16 / 9
        </div>
      </AspectRatio>
    </div>
  ),
  stack: () => (
    <Stack offset={10}>
      <Avatar fallback="AC" />
      <Avatar fallback="BS" />
      <Avatar fallback="CD" />
      <Avatar fallback="DW" />
    </Stack>
  ),
  join: () => (
    <Join>
      <Button variant="secondary">Left</Button>
      <Button variant="secondary">Center</Button>
      <Button variant="secondary">Right</Button>
    </Join>
  ),
  indicator: () => (
    <Indicator overlay={<Badge variant="destructive">3</Badge>}>
      <Button variant="secondary">Inbox</Button>
    </Indicator>
  ),
  'scroll-area': () => (
    <ScrollArea height="9rem" style={{ maxWidth: '20rem' }}>
      <Col>
        {Array.from({ length: 12 }, (_, i) => (
          <Text key={i}>Scrollable row {i + 1}</Text>
        ))}
      </Col>
    </ScrollArea>
  ),
  'reorder-list': () => {
    const [order, setOrder] = useState<ReorderItem[]>([
      { id: 'a', label: 'Overview' },
      { id: 'b', label: 'Activity' },
      { id: 'c', label: 'Settings' },
    ])
    return (
      <div style={{ maxWidth: '20rem' }}>
        <ReorderList value={order} onValueChange={setOrder} />
      </div>
    )
  },
  'wheel-picker': () => {
    const [hour, setHour] = useState('10')
    const [minute, setMinute] = useState('30')
    return (
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <WheelPicker
          ariaLabel="Hour"
          value={hour}
          onValueChange={setHour}
          options={Array.from({ length: 12 }, (_, i) => {
            const v = String(i + 1).padStart(2, '0')
            return { value: v, label: v }
          })}
        />
        <WheelPicker
          ariaLabel="Minute"
          value={minute}
          onValueChange={setMinute}
          options={Array.from({ length: 12 }, (_, i) => {
            const v = String(i * 5).padStart(2, '0')
            return { value: v, label: v }
          })}
        />
      </div>
    )
  },
  'virtual-list': () => (
    <div style={{ maxWidth: '20rem' }}>
      <VirtualList
        items={Array.from({ length: 5000 }, (_, i) => i)}
        itemHeight={36}
        height={180}
        ariaLabel="Five thousand rows"
        renderItem={(n) => <Text>Row {n + 1}</Text>}
      />
    </div>
  ),
  'infinite-scroll': () => (
    <div
      style={{
        maxWidth: '22rem',
        height: '10rem',
        overflowY: 'auto',
        border: '1px solid var(--cascivo-border-subtle)',
        borderRadius: 'var(--cascivo-radius-md)',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', padding: '0.75rem' }}>
        {Array.from({ length: 6 }, (_, i) => (
          <Text key={i}>Result {i + 1}</Text>
        ))}
      </div>
      {/* rootMargin 0 keeps the sentinel below the fold until the user scrolls, so the
          demo settles on the button instead of auto-loading on mount. */}
      <InfiniteScroll rootMargin="0px" onLoadMore={() => new Promise((r) => setTimeout(r, 800))} />
    </div>
  ),
  'large-title-header': () => (
    <div
      style={{
        maxWidth: '22rem',
        height: '11rem',
        border: '1px solid var(--cascivo-border-subtle)',
        borderRadius: 'var(--cascivo-radius-md)',
        overflow: 'hidden',
      }}
    >
      <LargeTitleHeader title="Library" actions={<Badge>12</Badge>}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
            padding: '0 1rem 1rem',
          }}
        >
          {Array.from({ length: 10 }, (_, i) => (
            <Text key={i}>Playlist {i + 1}</Text>
          ))}
        </div>
      </LargeTitleHeader>
    </div>
  ),
  'log-viewer': () => (
    <LogViewer
      maxHeight="10rem"
      lines={[
        { id: 1, text: '[12:00:01] Build started', level: 'info' },
        { id: 2, text: '[12:00:02] Resolving 128 modules', level: 'debug' },
        { id: 3, text: '[12:00:03] Deprecation: legacy API in use', level: 'warn' },
        { id: 4, text: '[12:00:04] Type error in src/app.tsx', level: 'error' },
        { id: 5, text: '[12:00:05] Build finished in 4.1s', level: 'info' },
      ]}
    />
  ),
  toc: () => (
    <Toc
      activeId="usage"
      items={[
        { id: 'overview', label: 'Overview', level: 1 },
        { id: 'usage', label: 'Usage', level: 1 },
        { id: 'props', label: 'Props', level: 2 },
        { id: 'accessibility', label: 'Accessibility', level: 1 },
      ]}
    />
  ),
  button: () => (
    <Row>
      <Button variant="primary">Primary</Button>
      <Button variant="secondary">Secondary</Button>
      <Button variant="ghost">Ghost</Button>
      <Button variant="destructive">Destructive</Button>
    </Row>
  ),
  input: () => (
    <Col>
      <Input label="Email address" placeholder="you@example.com" />
      <Input label="With hint" placeholder="Enter username" hint="Must be 3–20 characters" />
      <Input label="With error" error="Invalid email" defaultValue="not-an-email" />
    </Col>
  ),
  card: () => (
    <Card variant="elevated">
      <CardHeader>
        <CardTitle>Elevated card</CardTitle>
      </CardHeader>
      <CardContent>Shadow-elevated card. The shadow defines the boundary.</CardContent>
      <CardFooter>
        <Button size="sm" variant="ghost">
          Learn more
        </Button>
      </CardFooter>
    </Card>
  ),
  badge: () => (
    <Row>
      <Badge variant="default">New</Badge>
      <Badge variant="success">Active</Badge>
      <Badge variant="warning">Pending</Badge>
      <Badge variant="destructive">Deprecated</Badge>
      <Badge variant="outline">Beta</Badge>
    </Row>
  ),
  'action-sheet': () => (
    <OverlayDemo
      label="Share photo"
      render={(open, setOpen) => (
        <ActionSheet
          open={open}
          onOpenChange={setOpen}
          title="Share photo"
          actions={[
            { label: 'Copy link', onSelect: noop },
            { label: 'Delete', onSelect: noop, destructive: true },
          ]}
        />
      )}
    />
  ),
  'bottom-sheet': () => (
    <OverlayDemo
      label="Open filters"
      render={(open, setOpen) => (
        <BottomSheet open={open} onOpenChange={setOpen} title="Filters">
          <p>Drag the handle to resize.</p>
        </BottomSheet>
      )}
    />
  ),
  drawer: () => (
    <OverlayDemo
      label="Open drawer"
      render={(open, setOpen) => (
        <Drawer open={open} onOpenChange={setOpen} title="Settings">
          <p>Configure your preferences here.</p>
        </Drawer>
      )}
    />
  ),
  'app-shell': () => (
    <AppShell
      style={{ blockSize: '18rem', border: '1px solid var(--cascivo-border-subtle)' }}
      header={<Header brand="Acme" links={[{ label: 'Docs', href: '#' }]} />}
      nav={
        <SideNav
          items={[
            { label: 'Home', href: '#', icon: <Home size={16} />, active: true },
            { label: 'Users', href: '#', icon: <Users size={16} /> },
          ]}
        />
      }
    >
      <h3>Dashboard</h3>
    </AppShell>
  ),
  comparison: () => (
    <Comparison
      label="Reveal edited"
      before={<div style={{ blockSize: '10rem', background: 'var(--cascivo-color-accent)' }} />}
      after={<div style={{ blockSize: '10rem', background: 'var(--cascivo-color-surface)' }} />}
    />
  ),
  // position: fixed in the stylesheet; a transformed ancestor contains it inside the preview.
  fab: () => (
    <div style={{ position: 'relative', transform: 'translateZ(0)', blockSize: '14rem' }}>
      <Fab
        label="Create"
        actions={[
          { label: 'New note', icon: <Home size={16} />, onSelect: noop },
          { label: 'New folder', icon: <Server size={16} />, onSelect: noop },
        ]}
      >
        <Plus size={20} />
      </Fab>
    </div>
  ),
  header: () => (
    <Header
      brand="cascivo"
      links={[
        { label: 'Docs', href: '#' },
        { label: 'Components', href: '#' },
      ]}
      actions={<Button size="sm">Sign in</Button>}
    />
  ),
  image: () => (
    <Image
      src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='160'%3E%3Crect width='320' height='160' fill='%23888'/%3E%3C/svg%3E"
      alt="Grey placeholder"
      width={320}
      height={160}
      radius="md"
      zoom
    />
  ),
  menubar: () => (
    <Menubar
      aria-label="Editor"
      menus={[
        {
          id: 'file',
          label: 'File',
          items: [
            { id: 'new', label: 'New', onSelect: noop },
            { id: 'open', label: 'Open…', onSelect: noop },
          ],
        },
        { id: 'edit', label: 'Edit', items: [{ id: 'undo', label: 'Undo', onSelect: noop }] },
      ]}
    />
  ),
  'navigation-menu': () => (
    <NavigationMenu
      aria-label="Main"
      items={[
        { id: 'home', label: 'Home', href: '#' },
        {
          id: 'products',
          label: 'Products',
          content: (
            <ul style={{ margin: 0, padding: '0.5rem 1rem', listStyle: 'none' }}>
              <li>
                <a href="#">Analytics</a>
              </li>
              <li>
                <a href="#">Automation</a>
              </li>
            </ul>
          ),
        },
      ]}
    />
  ),
  'pull-to-refresh': () => (
    <PullToRefresh onRefresh={() => new Promise((resolve) => setTimeout(resolve, 800))}>
      <p>Pull down on a touch screen to refresh.</p>
    </PullToRefresh>
  ),
  resizable: () => (
    <div style={{ blockSize: '10rem' }}>
      <Resizable>
        <div style={{ padding: '1rem' }}>Editor</div>
        <div style={{ padding: '1rem' }}>Preview</div>
      </Resizable>
    </div>
  ),
  // The link is only visible while focused, so show it plus its target in a bounded box.
  'skip-nav': () => (
    <div>
      <SkipNavLink />
      <p class="muted">Press Tab to reveal the skip link.</p>
      <SkipNavTarget />
    </div>
  ),
  'swipe-item': () => (
    <SwipeItem
      trailingActions={[
        { label: 'Archive', onSelect: noop },
        { label: 'Delete', onSelect: noop, destructive: true },
      ]}
    >
      <div style={{ padding: '1rem' }}>Swipe this row (touch) for actions</div>
    </SwipeItem>
  ),
  'visually-hidden': () => (
    <Button variant="ghost" size="sm">
      <Plus size={16} />
      <VisuallyHidden>Add item</VisuallyHidden>
    </Button>
  ),
  modal: () => <ModalDemo />,
  spinner: () => (
    <Row>
      <Spinner size="sm" />
      <Spinner />
      <Spinner size="lg" />
    </Row>
  ),
  separator: () => (
    <Col>
      <span>Above</span>
      <Separator />
      <span>Below</span>
    </Col>
  ),
  alert: () => (
    <Col>
      <Alert variant="info" title="Heads up">
        Your trial ends in 3 days.
      </Alert>
      <Alert variant="success" title="Saved" dismissible>
        Your changes have been saved.
      </Alert>
      <Alert variant="destructive" title="Something went wrong" dismissible>
        We couldn't process your request.
      </Alert>
    </Col>
  ),
  'alert-list': () => <AlertList items={SAMPLE_ALERTS} onAcknowledge={() => {}} />,
  'alert-counter': () => <AlertCounter items={SAMPLE_ALERTS} />,
  'brightness-control': () => <BrightnessControl apply={false} />,
  avatar: () => (
    <Row>
      <Avatar fallback="JD" status="online" />
      <Avatar fallback="AB" size="lg" status="busy" />
      <Avatar src="https://invalid.example/x.png" alt="Broken" fallback="CD" size="xl" />
    </Row>
  ),
  textarea: () => (
    <Col>
      <Textarea label="Message" placeholder="Tell us what you think…" hint="Up to 500 chars" />
    </Col>
  ),
  select: () => (
    <Col>
      <Select
        label="Role"
        placeholder="Choose a role"
        options={[
          { value: 'admin', label: 'Admin' },
          { value: 'editor', label: 'Editor' },
          { value: 'viewer', label: 'Viewer' },
        ]}
      />
    </Col>
  ),
  checkbox: () => (
    <Col>
      <Checkbox label="Email notifications" defaultChecked />
      <Checkbox label="SMS notifications" />
      <Checkbox label="Select all" indeterminate />
    </Col>
  ),
  radio: () => (
    <RadioGroup name="plan" defaultValue="pro">
      <Radio value="free" label="Free" />
      <Radio value="pro" label="Pro" />
      <Radio value="team" label="Team" />
    </RadioGroup>
  ),
  toggle: () => <ToggleDemo />,
  slider: () => (
    <Col>
      <Slider label="Volume" defaultValue={60} />
    </Col>
  ),
  tooltip: () => (
    <Tooltip content="Copied to clipboard">
      <Button variant="secondary">Hover for tooltip</Button>
    </Tooltip>
  ),
  dropdown: () => (
    <Dropdown
      trigger={<Button>Actions ▾</Button>}
      items={[
        { label: 'Edit', value: 'edit' },
        { label: 'Duplicate', value: 'duplicate' },
        { kind: 'separator' as const },
        { label: 'Delete', value: 'delete' },
      ]}
    />
  ),
  toast: () => <ToastDemo />,
  tabs: () => (
    <Tabs defaultValue="account">
      <TabsList>
        <TabsTrigger value="account">Account</TabsTrigger>
        <TabsTrigger value="password">Password</TabsTrigger>
        <TabsTrigger value="team">Team</TabsTrigger>
      </TabsList>
      <TabsContent value="account">Manage your account settings and preferences.</TabsContent>
      <TabsContent value="password">Update your password and security options.</TabsContent>
      <TabsContent value="team">Invite teammates and manage their roles.</TabsContent>
    </Tabs>
  ),
  accordion: () => (
    <Accordion type="single" defaultValue="what">
      <AccordionItem value="what">
        <AccordionTrigger>What is cascivo?</AccordionTrigger>
        <AccordionContent>
          A CSS-native, signal-driven, AI-first React design system.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="how">
        <AccordionTrigger>How do I install it?</AccordionTrigger>
        <AccordionContent>Run npx cascivo add &lt;component&gt; to copy it in.</AccordionContent>
      </AccordionItem>
    </Accordion>
  ),
  kbd: () => (
    <Row>
      <span>
        Press <Kbd>⌘</Kbd> + <Kbd>K</Kbd> to search
      </span>
      <Kbd size="sm">Esc</Kbd>
    </Row>
  ),
  link: () => (
    <Row>
      <Link href="#">Standalone link</Link>
      <span>
        Inline text with an{' '}
        <Link variant="inline" href="#">
          inline link
        </Link>{' '}
        inside.
      </span>
      <Link href="https://example.com" external>
        External link
      </Link>
    </Row>
  ),
  breadcrumb: () => (
    <Col>
      <Breadcrumb
        items={[
          { label: 'Home', href: '#' },
          { label: 'Components', href: '#' },
          { label: 'Breadcrumb' },
        ]}
      />
      <Breadcrumb
        maxVisible={3}
        items={[
          { label: 'Home', href: '#' },
          { label: 'Design', href: '#' },
          { label: 'Tokens', href: '#' },
          { label: 'Color' },
        ]}
      />
    </Col>
  ),
  'side-nav': () => <SideNavDemo />,
  pagination: () => <PaginationDemo />,
  'progress-indicator': () => (
    <Col>
      <ProgressIndicator
        currentIndex={1}
        steps={[
          { label: 'Account', description: 'Basic info' },
          { label: 'Profile', description: 'Your details' },
          { label: 'Review' },
        ]}
      />
      <ProgressIndicator
        vertical
        currentIndex={2}
        steps={[{ label: 'Select plan' }, { label: 'Payment' }, { label: 'Confirm' }]}
      />
    </Col>
  ),
  tag: () => (
    <Row>
      <Tag>Default</Tag>
      <Tag variant="info">Info</Tag>
      <Tag variant="success">Success</Tag>
      <Tag variant="warning">Warning</Tag>
      <Tag variant="error">Error</Tag>
      <Tag variant="info" onDismiss={() => {}}>
        Dismissible
      </Tag>
      <Tag size="sm">Small</Tag>
    </Row>
  ),
  skeleton: () => (
    <Col>
      <Skeleton variant="text" lines={3} />
      <Skeleton variant="text" lines={2} ai />
      <Row>
        <Skeleton variant="circle" width="3rem" height="3rem" />
        <Skeleton variant="rect" width="8rem" height="3rem" />
      </Row>
    </Col>
  ),
  'progress-bar': () => (
    <Col>
      <ProgressBar label="Uploading" value={65} helperText="65 of 100 MB" />
      <ProgressBar label="Complete" value={100} status="success" />
      <ProgressBar label="Failed" value={40} status="error" helperText="Network error" />
      <ProgressBar label="Loading" size="sm" />
    </Col>
  ),
  'empty-state': () => (
    <Col>
      <EmptyState
        icon="📭"
        title="No messages yet"
        description="When you receive messages, they'll appear here."
        action={<Button size="sm">Compose</Button>}
      />
      <EmptyState size="lg" title="No results" description="Try adjusting your search filters." />
    </Col>
  ),
  'overflow-menu': () => (
    <Row>
      <OverflowMenu
        items={[
          { label: 'Edit', value: 'edit' },
          { label: 'Duplicate', value: 'duplicate' },
          { label: 'Delete', value: 'delete', destructive: true },
        ]}
        onSelect={() => {}}
      />
      <OverflowMenu
        size="sm"
        items={[
          { label: 'View', value: 'view' },
          { label: 'Archive', value: 'archive' },
        ]}
        onSelect={() => {}}
      />
    </Row>
  ),
  'number-input': () => <NumberInputDemo />,
  'data-table': () => <DataTableDemo />,
  'command-menu': () => <CommandMenuDemo />,
  form: () => <FormDemo />,
  'time-picker': () => (
    <Col>
      <TimePicker label="Meeting time" defaultValue="09:00" />
      <TimePicker label="With error" error="Invalid time" />
      <TimePicker label="Disabled" defaultValue="14:00" disabled />
    </Col>
  ),
  combobox: () => (
    <Col>
      <Combobox
        label="Country"
        options={[
          { value: 'us', label: 'United States' },
          { value: 'de', label: 'Germany' },
          { value: 'fr', label: 'France' },
        ]}
      />
      <Combobox
        label="Clearable"
        options={[
          { value: 'a', label: 'Apple' },
          { value: 'b', label: 'Banana' },
        ]}
        defaultValue="a"
        clearable
      />
      <Combobox label="With error" options={[{ value: 'x', label: 'Option X' }]} error="Required" />
    </Col>
  ),
  'date-picker': () => (
    <Col>
      <DatePicker label="Appointment" />
      <DatePicker label="Clearable" defaultValue="2024-06-15" clearable />
      <DatePicker label="With error" error="Date required" />
      <DatePicker label="Disabled" defaultValue="2024-01-01" disabled />
    </Col>
  ),
  'file-uploader': () => <FileUploaderDemo />,
  popover: () => (
    <Popover>
      <PopoverTrigger>
        <Button variant="secondary">Open popover</Button>
      </PopoverTrigger>
      <PopoverContent>
        <p style={{ margin: 0 }}>Anchored floating panel via CSS Anchor Positioning.</p>
      </PopoverContent>
    </Popover>
  ),
  menu: () => (
    <Menu>
      <MenuTrigger>
        <Button variant="secondary">Actions ▾</Button>
      </MenuTrigger>
      <MenuItem onSelect={() => {}}>Edit</MenuItem>
      <MenuItem onSelect={() => {}}>Duplicate</MenuItem>
      <MenuSeparator />
      <MenuItem onSelect={() => {}}>Delete</MenuItem>
    </Menu>
  ),
  'alert-dialog': () => <AlertDialogDemo />,
  sheet: () => <SheetDemo />,
  'context-menu': () => (
    <ContextMenu>
      <div
        style={{
          padding: '2rem',
          border: '2px dashed',
          borderRadius: '0.5rem',
          textAlign: 'center',
          userSelect: 'none',
        }}
      >
        Right-click anywhere here
      </div>
      <ContextMenuItem onSelect={() => {}}>Copy</ContextMenuItem>
      <ContextMenuItem onSelect={() => {}}>Paste</ContextMenuItem>
    </ContextMenu>
  ),
  'hover-card': () => (
    <HoverCard openDelay={200} closeDelay={100}>
      <HoverCardTrigger>
        <a href="#" style={{ textDecoration: 'underline' }}>
          @cascivo
        </a>
      </HoverCardTrigger>
      <HoverCardContent>
        <div>
          <strong>cascivo</strong>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.875rem' }}>
            CSS-native, signal-driven, AI-first React design system.
          </p>
        </div>
      </HoverCardContent>
    </HoverCard>
  ),
  'password-input': () => (
    <Col>
      <PasswordInput placeholder="Enter password" />
      <PasswordInput showStrengthMeter placeholder="Create password" />
    </Col>
  ),
  'multi-select': () => (
    <MultiSelect
      options={[
        { label: 'React', value: 'react', group: 'Libraries' },
        { label: 'Preact', value: 'preact', group: 'Libraries' },
        { label: 'Vue', value: 'vue', group: 'Frameworks' },
        { label: 'Svelte', value: 'svelte', group: 'Frameworks' },
        { label: 'Angular', value: 'angular', group: 'Frameworks' },
      ]}
      defaultValue={['react']}
      display="chips"
      clearable
      placeholder="Select frameworks"
    />
  ),
  'tags-input': () => (
    <TagsInput value={['react', 'typescript']} onValueChange={() => {}} placeholder="Add tag…" />
  ),
  'otp-input': () => <OtpInput value="123" onValueChange={() => {}} />,
  'segmented-control': () => (
    <SegmentedControl
      options={[
        { label: 'Day', value: 'day' },
        { label: 'Week', value: 'week' },
        { label: 'Month', value: 'month' },
      ]}
      value="week"
      onValueChange={() => {}}
    />
  ),
  'input-group': () => (
    <Col>
      <InputGroup prefix="https://">
        <Input placeholder="example.com" />
      </InputGroup>
      <InputGroup suffix=".com">
        <Input placeholder="Enter domain" />
      </InputGroup>
      <InputGroup>
        <InputGroupAddon>
          <svg viewBox="0 0 16 16" width="16" height="16">
            <circle cx="6" cy="6" r="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M10 10l3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </InputGroupAddon>
        <Input placeholder="Search…" aria-label="Search" />
      </InputGroup>
      <ButtonGroup>
        <Button variant="secondary">Left</Button>
        <Button variant="secondary">Center</Button>
        <Button variant="secondary">Right</Button>
      </ButtonGroup>
    </Col>
  ),
  'rating-group': () => (
    <Col>
      <RatingGroup value={3} onValueChange={() => {}} />
      <RatingGroup value={4} readOnly size="lg" />
    </Col>
  ),
  editable: () => (
    <Col>
      <Editable value="Click to edit this text" onValueChange={() => {}} />
      <Editable value="" onValueChange={() => {}} placeholder="Add a title…" />
    </Col>
  ),
  switcher: () => (
    <Switcher
      items={[
        { label: 'Console', href: '#', active: true, icon: <Grid size={16} /> },
        { label: 'Billing', href: '#' },
        { divider: true },
        { label: 'Documentation', href: '#' },
      ]}
    />
  ),
  'radio-card': () => (
    <RadioCardGroup name="plan-demo" defaultValue="pro" label="Plan">
      <RadioCard value="free" title="Free" description="2 projects, community support" />
      <RadioCard value="pro" title="Pro" description="Unlimited projects, email support" />
      <RadioCard value="team" title="Team" description="SSO, audit log, priority support" />
    </RadioCardGroup>
  ),
  'checkbox-card': () => (
    <div style={{ display: 'grid', gap: 12 }}>
      <CheckboxCard
        title="Automated backups"
        description="Daily snapshots, 30-day retention"
        defaultChecked
      />
      <CheckboxCard title="Monitoring" description="Metrics + alerting" />
      <CheckboxCard title="Audit log" description="Requires Team plan" disabled />
    </div>
  ),
  'header-panel': () => <HeaderPanelDemo />,
  // ShellHeader is the console application header. Header is the marketing/landing header.
  // Use ShellHeader for console apps; use Header for landing pages.
  'shell-header': () => (
    <ShellHeader
      brand={{ prefix: 'cascivo', name: 'Console', href: '#' }}
      nav={[
        { label: 'Overview', href: '#', active: true },
        {
          label: 'Resources',
          items: [
            { label: 'Instances', href: '#' },
            { label: 'Volumes', href: '#' },
          ],
        },
      ]}
      actions={[
        {
          id: 'help',
          label: 'Help',
          icon: (
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <path
                d="M6.5 6a1.5 1.5 0 0 1 3 .5c0 .8-.8 1.2-1.5 2M8 11.5v.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          ),
        },
      ]}
    />
  ),
  blockquote: () => (
    <Blockquote>
      The heart of software is its ability to solve domain-related problems for its user.
    </Blockquote>
  ),
  code: () => (
    <Row>
      <Code>const x = signal(42)</Code>
      <Code size="sm">npm install</Code>
    </Row>
  ),
  'code-snippet': () => (
    <Col>
      <CodeSnippet variant="single" code={`import { Button } from '@cascivo/components/button'`} />
      <CodeSnippet
        variant="multi"
        code={`export function App() {\n  return <Button>Get started</Button>\n}`}
        showLineNumbers
      />
    </Col>
  ),
  heading: () => (
    <Col>
      <Heading level={1} size="xl">
        Heading 1
      </Heading>
      <Heading level={2} size="lg">
        Heading 2
      </Heading>
      <Heading level={3}>Heading 3</Heading>
      <Heading level={4} size="sm">
        Heading 4
      </Heading>
    </Col>
  ),
  text: () => (
    <Col>
      <Text>Body text at default size — readable at paragraph scale.</Text>
      <Text size="sm" muted>
        Small subtle text for captions or helper hints.
      </Text>
    </Col>
  ),
  prose: () => (
    <Prose>
      <h2>Design principles</h2>
      <p>
        cascivo is CSS-native, signal-driven, and AI-first. Every component is owned by your
        project.
      </p>
      <ul>
        <li>No Tailwind required</li>
        <li>Copy-paste via CLI</li>
      </ul>
    </Prose>
  ),
  label: () => (
    <Col>
      <Label>Email address</Label>
      <Label required>Required field</Label>
      <Label disabled>Disabled field</Label>
    </Col>
  ),
  'icon-button': () => (
    <Row>
      <IconButton label="Edit" icon={<Edit size={16} />} />
      <IconButton label="Add" icon={<Plus size={16} />} variant="outline" />
      <IconButton label="Settings" icon={<Settings size={16} />} size="sm" />
    </Row>
  ),
  status: () => (
    <Col>
      <Status status="success">Operational</Status>
      <Status status="warning">Degraded</Status>
      <Status status="error">Outage</Status>
      <Status status="neutral" pulse>
        Checking
      </Status>
    </Col>
  ),
  stat: () => (
    <Row>
      <Stat label="Revenue" value="$12,400" delta="+8.2%" trend="up" />
      <Stat label="Uptime" value="99.9%" />
      <Stat label="Errors" value="3" delta="-1" trend="down" />
    </Row>
  ),
  notification: () => (
    <Col>
      <Notification
        title="Deployment complete"
        description="v2.1.0 shipped to production."
        variant="success"
      />
      <Notification
        title="High memory usage"
        description="Instance memory exceeds 90%."
        variant="warning"
        dismissible
      />
    </Col>
  ),
  item: () => (
    <Col>
      <Item>First item</Item>
      <Item>Second item</Item>
      <Item>Third item</Item>
    </Col>
  ),
  list: () => (
    <Col>
      <List>
        <ListItem>Alpha</ListItem>
        <ListItem>Beta</ListItem>
        <ListItem>Gamma</ListItem>
      </List>
      <List as="ol" marker="decimal">
        <ListItem>First step</ListItem>
        <ListItem>Second step</ListItem>
      </List>
    </Col>
  ),
  'contained-list': () => (
    <ContainedList label="Team members">
      <ContainedListItem>Alice Chen</ContainedListItem>
      <ContainedListItem>Bob Smith</ContainedListItem>
      <ContainedListItem>Carol Davis</ContainedListItem>
    </ContainedList>
  ),
  'data-list': () => (
    <DataList
      items={[
        { label: 'Plan', value: 'Pro' },
        { label: 'Region', value: 'us-east-1' },
        { label: 'Status', value: 'Active' },
      ]}
    />
  ),
  'structured-list': () => (
    <StructuredList
      headers={['Name', 'Role', 'Status']}
      items={[
        { id: '1', cells: ['Alice Chen', 'Engineer', 'Active'] },
        { id: '2', cells: ['Bob Smith', 'Designer', 'Away'] },
      ]}
    />
  ),
  'native-select': () => (
    <Col>
      <NativeSelect
        aria-label="Country"
        placeholder="Choose a country"
        options={[
          { value: 'us', label: 'United States' },
          { value: 'de', label: 'Germany' },
          { value: 'fr', label: 'France' },
        ]}
      />
      <NativeSelect
        aria-label="Size"
        size="sm"
        options={[
          { value: 'xs', label: 'Extra small' },
          { value: 'sm', label: 'Small' },
          { value: 'md', label: 'Medium' },
        ]}
      />
    </Col>
  ),
  search: () => (
    <Col>
      <Search placeholder="Search components…" />
      <Search placeholder="Search files…" size="sm" />
    </Col>
  ),
  field: () => (
    <Col>
      <Field label="Username" description="3–20 characters, letters and numbers only">
        <Input placeholder="your-username" />
      </Field>
      <Field label="Email" required>
        <Input type="email" placeholder="you@example.com" />
      </Field>
      <Field label="API key" error="Invalid format — must start with sk-">
        <Input defaultValue="not-valid" />
      </Field>
    </Col>
  ),
  'inline-loading': () => (
    <Col>
      <InlineLoading status="active" label="Loading data…" />
      <InlineLoading status="finished" label="Data loaded" />
      <InlineLoading status="error" label="Failed to load" />
    </Col>
  ),
  'ai-status': () => (
    <Col>
      <AiStatus status="thinking" />
      <AiStatus status="generating" onStop={() => {}} />
      <AiStatus status="complete" />
      <AiStatus status="error" />
    </Col>
  ),
  'shimmer-text': () => (
    <Col>
      <ShimmerText>Thinking…</ShimmerText>
      <ShimmerText as="p">Searching 12 documents…</ShimmerText>
    </Col>
  ),
  'typing-indicator': () => (
    <Row>
      <TypingIndicator />
    </Row>
  ),
  reasoning: () => (
    <Col>
      <Reasoning streaming>
        The user wants last quarter’s revenue by region, so I will start from the totals table…
      </Reasoning>
      <Reasoning duration={12}>
        I compared the totals for each region against the previous quarter.
      </Reasoning>
    </Col>
  ),
  'chain-of-thought': () => (
    <ChainOfThought
      items={[
        {
          id: 'search',
          title: 'Searched the docs for “refund policy”',
          status: 'complete',
          detail: 'docs/billing.md · docs/terms.md · docs/faq.md',
        },
        { id: 'read', title: 'Reading 3 pages', status: 'active' },
        { id: 'answer', title: 'Write the answer', status: 'pending' },
      ]}
    />
  ),
  'tool-call': () => (
    <Col>
      <ToolCall name="search_web" status="running" input={'{ "query": "cascivo pricing" }'} />
      <ToolCall
        name="send_email"
        status="awaiting-approval"
        input={'{ "to": "team@example.com", "subject": "Weekly report" }'}
        actions={
          <>
            <Button variant="ghost" size="sm">
              Deny
            </Button>
            <Button size="sm">Approve</Button>
          </>
        }
      />
      <ToolCall name="fetch_page" status="error" error="The page returned 404." />
    </Col>
  ),
  'ai-badge': () => (
    <Col>
      <Row>
        <AiBadge />
        <AiBadge>
          This summary was generated by an AI model from the last 30 days of tickets. Check
          important details.
        </AiBadge>
        <AiBadge edited onRevert={() => {}} />
      </Row>
      <Card ai>
        <CardHeader actions={<AiBadge />}>
          <CardTitle>Weekly summary</CardTitle>
        </CardHeader>
        <CardContent>Ticket volume fell 8%; refunds remain the top topic.</CardContent>
      </Card>
      <Card ai="generating">
        <CardContent>Drafting the release notes…</CardContent>
      </Card>
      <Input label="Subject" ai defaultValue="Weekly report — week 40" />
    </Col>
  ),
  sources: () => (
    <Sources
      items={[
        { title: 'Refund policy', url: 'https://example.com/refunds' },
        {
          title: 'Terms of service',
          url: 'https://example.com/terms',
          description: '§4 covers cancellations.',
        },
      ]}
    />
  ),
  'inline-citation': () => (
    <p>
      Refunds are available for 30 days after purchase.
      <InlineCitation
        index={1}
        source={{ title: 'Refund policy', url: 'https://example.com/refunds' }}
      />{' '}
      Annual plans can be cancelled at any time.
      <InlineCitation
        index={2}
        source={{ title: 'Terms of service', url: 'https://example.com/terms' }}
      />
    </p>
  ),
  'ai-disclaimer': () => <AiDisclaimer />,
  'message-actions': () => (
    <MessageActions
      copyValue="Refunds are available for 30 days."
      defaultFeedback="good"
      onFeedbackChange={() => {}}
      onRegenerate={() => {}}
    />
  ),
  'prompt-suggestions': () => (
    <PromptSuggestions
      items={['Summarise this week’s tickets', 'Draft a release note', 'What changed in v2?']}
      onSelect={() => {}}
    />
  ),
  'context-meter': () => (
    <Col>
      <ContextMeter value={12400} max={200000} />
      <ContextMeter value={172000} max={200000} />
      <ContextMeter value={196000} max={200000} />
    </Col>
  ),
  'streaming-text': () => (
    <StreamingText text="Hello, I am cascivo — the AI-first design system." />
  ),
  terminal: () => (
    <Terminal
      lines={[
        { text: 'npx cascivo add ai-status', prefix: '$', type: 'command' },
        { text: 'Added ai-status, shimmer-text and button.', type: 'output' },
        { text: '# done in 1.2s', type: 'comment' },
      ]}
    />
  ),
  'copy-button': () => (
    <Row>
      <CopyButton value="npx cascivo add button" />
      <CopyButton value="npm install @cascivo/core" size="sm" />
    </Row>
  ),
  'share-menu': () => (
    <Row>
      <ShareMenu url="https://cascivo.com" text="cascivo — the CSS-native React design system" />
      <ShareMenu url="https://cascivo.com" items={['bluesky', 'mastodon']} size="sm" />
    </Row>
  ),
  progress: () => (
    <Col>
      <Progress value={65} aria-label="Uploading" />
      <Progress value={100} variant="success" aria-label="Complete" />
      <Progress variant="error" aria-label="Failed" />
      <Progress size="sm" value={40} aria-label="Loading" />
    </Col>
  ),
  'progress-circle': () => (
    <Row>
      <ProgressCircle value={75} />
      <ProgressCircle value={45} size="sm" />
      <ProgressCircle value={90} size="lg" />
    </Row>
  ),
  'radial-progress': () => (
    <Row>
      <RadialProgress value={65}>65%</RadialProgress>
      <RadialProgress value={90} variant="success" size="sm" />
      <RadialProgress value={30} variant="error">
        30%
      </RadialProgress>
    </Row>
  ),
  'chat-bubble': () => (
    <Col>
      <ChatBubble side="start" name="Alice" time="2:14 PM">
        Hey, have you seen the new cascivo docs?
      </ChatBubble>
      <ChatBubble side="end" time="2:15 PM">
        Yes! The component previews are looking great.
      </ChatBubble>
    </Col>
  ),
  steps: () => (
    <Col>
      <Steps
        steps={[
          { label: 'Account', state: 'complete' },
          { label: 'Profile', state: 'active' },
          { label: 'Review', state: 'pending' },
        ]}
      />
    </Col>
  ),
  filter: () => (
    <Filter
      defaultValue={['react']}
      options={[
        { value: 'react', label: 'React' },
        { value: 'vue', label: 'Vue' },
        { value: 'svelte', label: 'Svelte' },
        { value: 'angular', label: 'Angular' },
      ]}
    />
  ),
  timeline: () => (
    <Timeline
      items={[
        { id: '1', title: 'Deployment started', time: '2:00 PM', status: 'complete' },
        { id: '2', title: 'Tests passed', time: '2:03 PM', status: 'current' },
        { id: '3', title: 'Deploy to production', status: 'upcoming' },
      ]}
    />
  ),
  tile: () => (
    <Row>
      <Tile value="free">Free plan</Tile>
      <Tile value="pro" defaultSelected>
        Pro plan
      </Tile>
      <Tile value="team">Team plan</Tile>
    </Row>
  ),
  'menu-button': () => (
    <MenuButton
      label="Actions"
      items={[
        { id: 'edit', label: 'Edit' },
        { id: 'duplicate', label: 'Duplicate' },
        { id: 'delete', label: 'Delete' },
      ]}
    />
  ),
  'button-group': () => <ButtonGroupDemo />,
  calendar: () => <CalendarDemo />,
  carousel: () => <CarouselDemo />,
  collapsible: () => <CollapsibleDemo />,
  'color-picker': () => <ColorPickerDemo />,
  'date-range-picker': () => <DateRangePickerDemo />,
  swap: () => <SwapDemo />,
  'toggle-group': () => <ToggleGroupDemo />,
  'tree-view': () => <TreeViewDemo />,
}

function HeaderPanelDemo() {
  const [open, setOpen] = useState(false)
  return (
    <div style={{ minBlockSize: '120px' }}>
      <Button onClick={() => setOpen((v) => !v)}>Toggle panel</Button>
      <HeaderPanel open={open} onClose={() => setOpen(false)} label="Notifications">
        <p style={{ margin: 0 }}>3 unread notifications</p>
      </HeaderPanel>
    </div>
  )
}

function AlertDialogDemo() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="destructive" onClick={() => setOpen(true)}>
        Delete item
      </Button>
      <AlertDialog
        open={open}
        title="Delete item"
        description="This cannot be undone. The item will be permanently deleted."
        variant="destructive"
        onConfirm={() => setOpen(false)}
        onCancel={() => setOpen(false)}
      />
    </>
  )
}

function SheetDemo() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Open settings
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Settings">
        <p>Configure your preferences here.</p>
      </Sheet>
    </>
  )
}

/** A trigger button plus an overlay opened by it; the overlays are modal, so none is open on load. */
function OverlayDemo({
  label,
  render,
}: {
  label: string
  render: (open: boolean, setOpen: (open: boolean) => void) => JSX.Element
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {label}
      </Button>
      {render(open, setOpen)}
    </>
  )
}

const noop = () => {}

function FileUploaderDemo() {
  const [files, setFiles] = useState<UploaderFile[]>([
    { id: '1', name: 'report.pdf', size: 1024 * 102, status: 'complete' },
    { id: '2', name: 'data.csv', size: 1024 * 5, status: 'uploading' },
  ])
  return (
    <FileUploader
      files={files}
      multiple
      onFilesAdded={(added) => {
        const next: UploaderFile[] = added.map((f) => ({
          id: crypto.randomUUID(),
          name: f.name,
          size: f.size,
          status: 'uploading' as const,
        }))
        setFiles((prev) => [...prev, ...next])
      }}
      onRemove={(id) => setFiles((prev) => prev.filter((f) => f.id !== id))}
    />
  )
}
