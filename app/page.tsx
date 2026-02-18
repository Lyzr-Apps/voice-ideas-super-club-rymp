'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { useLyzrAgentEvents } from '@/lib/lyzrAgentEvents'
import { AgentActivityPanel } from '@/components/AgentActivityPanel'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FiHome, FiMic, FiSettings, FiSearch, FiCoffee, FiCopy, FiEdit2, FiTrash2, FiLock, FiX, FiChevronLeft, FiPlus, FiDownload, FiCheck, FiAlertCircle, FiClock } from 'react-icons/fi'

// ---- Constants ----

const TRANSCRIPT_AGENT_ID = '69955eeae5514a50d82e9599'
const IDEA_EXPANSION_AGENT_ID = '69955efbf73b5d7f4470d2eb'

const STORAGE_KEY_THOUGHTS = 'voice_ideas_thoughts'
const STORAGE_KEY_CATEGORIES = 'voice_ideas_categories'

// ---- Types ----

interface Thought {
  id: string
  transcript: string
  summary: string
  category: string
  suggestedTitle: string
  confidenceScore: number
  intentFlags: string[]
  timestamp: number
  expansion?: IdeaExpansion
}

interface IdeaExpansion {
  features: string[]
  userStories: string[]
  mvpScope: string[]
  futureScope: string[]
  risks: string[]
  nextActions: string[]
  timestamp: number
}

interface CategoryItem {
  id: string
  name: string
  isDefault: boolean
}

const DEFAULT_CATEGORIES: CategoryItem[] = [
  { id: '1', name: 'Product Idea', isDefault: true },
  { id: '2', name: 'Research Topic', isDefault: true },
  { id: '3', name: 'Meeting Notes', isDefault: true },
  { id: '4', name: 'Personal Thought', isDefault: true },
  { id: '5', name: 'Task/Todo', isDefault: true },
  { id: '6', name: 'Creative Writing', isDefault: true },
  { id: '7', name: 'Business Strategy', isDefault: true },
  { id: '8', name: 'Technical Note', isDefault: true },
]

const SAMPLE_THOUGHTS: Thought[] = [
  {
    id: 'sample-1',
    transcript: 'I had an idea for a mobile app that helps people track their reading habits. It would let users scan book barcodes, log reading sessions, set reading goals, and share progress with friends. Maybe even integrate with local library systems.',
    summary: 'A mobile reading tracker app with barcode scanning, session logging, goal setting, social sharing, and library integration.',
    category: 'Product Idea',
    suggestedTitle: 'Reading Habit Tracker App',
    confidenceScore: 0.92,
    intentFlags: ['product_idea', 'mobile_app'],
    timestamp: Date.now() - 3600000 * 2,
  },
  {
    id: 'sample-2',
    transcript: 'Need to look into the latest research on transformer architectures for small language models. Specifically interested in distillation techniques and quantization methods that could enable on-device inference.',
    summary: 'Research investigation into transformer distillation and quantization for efficient on-device small language models.',
    category: 'Research Topic',
    suggestedTitle: 'Small LM Optimization Research',
    confidenceScore: 0.88,
    intentFlags: ['research', 'technical'],
    timestamp: Date.now() - 3600000 * 24,
  },
  {
    id: 'sample-3',
    transcript: 'Team standup notes: Backend API migration is 80 percent complete. Frontend team blocked on design tokens. QA found three critical bugs in the checkout flow. Sprint review moved to Friday.',
    summary: 'Standup meeting covering API migration progress, frontend blockers on design tokens, critical checkout bugs, and rescheduled sprint review.',
    category: 'Meeting Notes',
    suggestedTitle: 'Sprint Standup - API Migration Update',
    confidenceScore: 0.95,
    intentFlags: ['meeting', 'status_update'],
    timestamp: Date.now() - 3600000 * 48,
    expansion: {
      features: [
        'API migration tracking dashboard',
        'Design token management system',
        'Bug severity classification',
        'Sprint calendar integration',
        'Team blocker alerts',
        'Progress percentage tracking',
        'Meeting notes auto-summary',
        'Action item extraction',
      ],
      userStories: [
        'As a team lead, I want to track API migration progress so I can report to stakeholders.',
        'As a frontend developer, I want design tokens resolved so I can unblock my work.',
        'As a QA engineer, I want critical bugs prioritized so they are fixed before release.',
      ],
      mvpScope: [
        'Basic meeting notes capture',
        'Action item extraction',
        'Bug tracking integration',
      ],
      futureScope: [
        'Automated standup summaries',
        'Sprint velocity tracking',
        'Cross-team dependency mapping',
      ],
      risks: [
        'API migration delays could cascade to other teams',
        'Design token blockers may extend beyond current sprint',
      ],
      nextActions: [
        'Follow up on design token resolution with design team',
        'Prioritize three critical checkout bugs for immediate fix',
        'Confirm Friday sprint review with all stakeholders',
      ],
      timestamp: Date.now() - 3600000 * 47,
    },
  },
  {
    id: 'sample-4',
    transcript: 'What if we created a subscription box service focused on artisan coffee from small farms around the world. Each month could feature a different region with tasting notes, brewing guides, and the story of the farmers.',
    summary: 'Artisan coffee subscription box featuring monthly regional selections with tasting notes, brewing guides, and farmer stories.',
    category: 'Business Strategy',
    suggestedTitle: 'Global Artisan Coffee Subscription',
    confidenceScore: 0.90,
    intentFlags: ['business_idea', 'subscription_model'],
    timestamp: Date.now() - 3600000 * 72,
  },
]

// ---- Helpers ----

function parseAgentResult(result: any): any {
  if (!result) return {}
  if (typeof result === 'string') {
    try {
      return JSON.parse(result)
    } catch {
      return { text: result }
    }
  }
  if (typeof result === 'object' && result.response) {
    const inner = result.response?.result
    if (typeof inner === 'string') {
      try {
        return JSON.parse(inner)
      } catch {
        return { text: inner }
      }
    }
    return inner || {}
  }
  return result
}

function getRelativeTime(timestamp: number): string {
  const now = Date.now()
  const diff = now - timestamp
  const seconds = Math.floor(diff / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (seconds < 60) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  if (hours < 24) return `${hours}h ago`
  if (days < 7) return `${days}d ago`
  return new Date(timestamp).toLocaleDateString()
}

function copyToClipboard(text: string) {
  navigator.clipboard.writeText(text).catch(() => {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
  })
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9)
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

// ---- Sub-components ----

function SkeletonBlock() {
  return (
    <div className="space-y-3 p-4">
      <div className="animate-shimmer h-4 w-3/4 rounded" />
      <div className="animate-shimmer h-4 w-full rounded" />
      <div className="animate-shimmer h-4 w-5/6 rounded" />
      <div className="animate-shimmer h-3 w-1/2 rounded mt-4" />
    </div>
  )
}

function EmptyTimeline() {
  return (
    <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
      <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mb-6">
        <FiMic className="w-7 h-7 text-muted-foreground" />
      </div>
      <h3 className="font-serif font-semibold text-lg text-foreground mb-2 tracking-wide">No thoughts yet</h3>
      <p className="text-muted-foreground text-sm max-w-xs">Tap the Record button below to capture your first idea with your voice.</p>
    </div>
  )
}

function ThoughtCard({
  thought,
  onClick,
}: {
  thought: Thought
  onClick: () => void
}) {
  return (
    <Card
      className="cursor-pointer transition-all duration-300 hover:shadow-xl hover:shadow-black/20 bg-card border-border"
      onClick={onClick}
    >
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <h3 className="font-serif font-semibold text-foreground text-base truncate tracking-wide">
              {thought.suggestedTitle || thought.transcript.slice(0, 50)}
            </h3>
            <p className="text-muted-foreground text-sm mt-1 line-clamp-2">
              {thought.summary || thought.transcript}
            </p>
          </div>
          {thought.expansion && (
            <div className="flex-shrink-0 mt-1">
              <FiCoffee className="w-4 h-4 text-[hsl(36,60%,31%)]" />
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 mt-3">
          <Badge variant="secondary" className="bg-[hsl(36,60%,31%)] text-[hsl(35,20%,95%)] border-none text-xs font-sans">
            {thought.category}
          </Badge>
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <FiClock className="w-3 h-3" />
            {getRelativeTime(thought.timestamp)}
          </span>
        </div>
      </CardContent>
    </Card>
  )
}

function ExpansionSection({
  title,
  items,
  icon,
}: {
  title: string
  items: string[]
  icon?: React.ReactNode
}) {
  const safeItems = Array.isArray(items) ? items : []
  if (safeItems.length === 0) return null
  return (
    <Card className="bg-card border-border">
      <CardHeader className="pb-2 pt-4 px-4">
        <CardTitle className="text-sm font-serif font-semibold tracking-wide flex items-center gap-2 text-foreground">
          {icon}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4">
        <ul className="space-y-1.5">
          {safeItems.map((item, idx) => (
            <li key={idx} className="text-sm text-muted-foreground flex items-start gap-2">
              <span className="text-[hsl(36,60%,31%)] mt-1 flex-shrink-0">&#8226;</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

function AgentStatusSection({
  activeAgentId,
}: {
  activeAgentId: string | null
}) {
  const agents = [
    { id: TRANSCRIPT_AGENT_ID, name: 'Transcript Processing Agent', purpose: 'Analyzes transcripts, generates summaries and categories' },
    { id: IDEA_EXPANSION_AGENT_ID, name: 'Idea Expansion Agent', purpose: 'Expands ideas with features, user stories, MVP scope' },
  ]

  return (
    <Card className="bg-card border-border">
      <CardHeader className="pb-2 pt-4 px-4">
        <CardTitle className="text-sm font-serif font-semibold tracking-wide text-foreground">Agent Status</CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4 space-y-2">
        {agents.map((agent) => (
          <div key={agent.id} className="flex items-center gap-3">
            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${activeAgentId === agent.id ? 'bg-green-400 animate-pulse' : 'bg-muted-foreground/40'}`} />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground truncate">{agent.name}</p>
              <p className="text-xs text-muted-foreground truncate">{agent.purpose}</p>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

// ---- Main Page ----

export default function Page() {
  // Navigation state
  const [activeTab, setActiveTab] = useState<'home' | 'record' | 'settings'>('home')
  const [detailThoughtId, setDetailThoughtId] = useState<string | null>(null)

  // Data state
  const [thoughts, setThoughts] = useState<Thought[]>([])
  const [categories, setCategories] = useState<CategoryItem[]>(DEFAULT_CATEGORIES)

  // Sample data toggle
  const [showSampleData, setShowSampleData] = useState(false)

  // Search & filter
  const [searchQuery, setSearchQuery] = useState('')
  const [activeFilter, setActiveFilter] = useState('All')

  // Recording state
  const [isRecording, setIsRecording] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [interimTranscript, setInterimTranscript] = useState('')
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [recordingError, setRecordingError] = useState('')
  const [showRecordModal, setShowRecordModal] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState('auto-detect')
  const [isProcessing, setIsProcessing] = useState(false)
  const [processingError, setProcessingError] = useState('')

  // Expansion
  const [isExpanding, setIsExpanding] = useState(false)
  const [expandingError, setExpandingError] = useState('')

  // Active agent tracking
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Settings
  const [newCategoryName, setNewCategoryName] = useState('')
  const [showAddCategory, setShowAddCategory] = useState(false)
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null)
  const [editCategoryName, setEditCategoryName] = useState('')
  const [showClearConfirm, setShowClearConfirm] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null)

  // Copy feedback
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // Agent activity
  const [sessionId, setSessionId] = useState<string | null>(null)
  const agentActivity = useLyzrAgentEvents(sessionId)

  // Show agent panel
  const [showAgentPanel, setShowAgentPanel] = useState(false)

  // Refs
  const recognitionRef = useRef<any>(null)
  const timerRef = useRef<NodeJS.Timeout | null>(null)

  // ---- LocalStorage persistence ----
  useEffect(() => {
    try {
      const storedThoughts = localStorage.getItem(STORAGE_KEY_THOUGHTS)
      if (storedThoughts) {
        const parsed = JSON.parse(storedThoughts)
        if (Array.isArray(parsed)) setThoughts(parsed)
      }
      const storedCategories = localStorage.getItem(STORAGE_KEY_CATEGORIES)
      if (storedCategories) {
        const parsed = JSON.parse(storedCategories)
        if (Array.isArray(parsed)) setCategories(parsed)
      }
    } catch {
      // ignore parse errors
    }
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_THOUGHTS, JSON.stringify(thoughts))
    } catch {
      // ignore
    }
  }, [thoughts])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(categories))
    } catch {
      // ignore
    }
  }, [categories])

  // ---- Computed ----
  const displayThoughts = showSampleData && thoughts.length === 0 ? SAMPLE_THOUGHTS : thoughts

  const filteredThoughts = displayThoughts.filter((t) => {
    const matchesFilter = activeFilter === 'All' || t.category === activeFilter
    const matchesSearch = searchQuery === '' ||
      (t.suggestedTitle ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.summary ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.transcript ?? '').toLowerCase().includes(searchQuery.toLowerCase())
    return matchesFilter && matchesSearch
  }).sort((a, b) => b.timestamp - a.timestamp)

  const detailThought = detailThoughtId
    ? displayThoughts.find((t) => t.id === detailThoughtId) ?? null
    : null

  const allCategoryNames = ['All', ...categories.map((c) => c.name)]

  // ---- Recording ----
  const startRecording = useCallback(() => {
    setRecordingError('')
    setTranscript('')
    setInterimTranscript('')
    setRecordingSeconds(0)

    const SpeechRecognitionCtor = typeof window !== 'undefined'
      ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      : null

    if (!SpeechRecognitionCtor) {
      setRecordingError('Speech recognition is not supported in this browser. Please use Chrome or Edge.')
      return
    }

    const recognition = new SpeechRecognitionCtor()
    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = 'en-US'

    recognition.onresult = (event: any) => {
      let finalText = ''
      let interimText = ''
      for (let i = 0; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          finalText += event.results[i][0].transcript
        } else {
          interimText += event.results[i][0].transcript
        }
      }
      if (finalText) setTranscript(finalText)
      setInterimTranscript(interimText)
    }

    recognition.onerror = (event: any) => {
      setRecordingError(`Speech recognition error: ${event.error}`)
      setIsRecording(false)
      if (timerRef.current) clearInterval(timerRef.current)
    }

    recognition.onend = () => {
      setIsRecording(false)
      if (timerRef.current) clearInterval(timerRef.current)
    }

    recognitionRef.current = recognition
    recognition.start()
    setIsRecording(true)

    timerRef.current = setInterval(() => {
      setRecordingSeconds((prev) => prev + 1)
    }, 1000)
  }, [])

  const stopRecording = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop()
      recognitionRef.current = null
    }
    setIsRecording(false)
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  // ---- Process transcript ----
  const processTranscript = useCallback(async (text: string) => {
    if (!text.trim()) {
      setProcessingError('No transcript to process. Please record or type your thought.')
      return
    }

    setIsProcessing(true)
    setProcessingError('')
    setActiveAgentId(TRANSCRIPT_AGENT_ID)

    const categoryNames = categories.map((c) => c.name)
    const categoryContext = selectedCategory !== 'auto-detect'
      ? `The user has manually selected the category "${selectedCategory}". Use this as the detected_category.`
      : `Available categories: ${categoryNames.join(', ')}. Auto-detect the best category.`

    try {
      const result = await callAIAgent(
        `Analyze this voice transcript and generate a summary, category, confidence score, intent flags, and a suggested title. ${categoryContext} Transcript: "${text}"`,
        TRANSCRIPT_AGENT_ID
      )

      if (result?.session_id) {
        setSessionId(result.session_id)
      }

      setActiveAgentId(null)

      if (result?.success) {
        const data = parseAgentResult(result)
        const newThought: Thought = {
          id: generateId(),
          transcript: text,
          summary: data?.summary ?? '',
          category: selectedCategory !== 'auto-detect' ? selectedCategory : (data?.detected_category ?? 'Personal Thought'),
          suggestedTitle: data?.suggested_title ?? text.slice(0, 50),
          confidenceScore: typeof data?.confidence_score === 'number' ? data.confidence_score : 0,
          intentFlags: Array.isArray(data?.intent_flags) ? data.intent_flags : [],
          timestamp: Date.now(),
        }

        setThoughts((prev) => [newThought, ...prev])
        setTranscript('')
        setInterimTranscript('')
        setSelectedCategory('auto-detect')
        setRecordingSeconds(0)
        setShowRecordModal(false)
      } else {
        setProcessingError(result?.error ?? 'Failed to process transcript. Please try again.')
      }
    } catch (err: any) {
      setProcessingError(err?.message ?? 'An unexpected error occurred.')
      setActiveAgentId(null)
    } finally {
      setIsProcessing(false)
      setActiveAgentId(null)
    }
  }, [categories, selectedCategory])

  // ---- Expand idea ----
  const expandIdea = useCallback(async (thought: Thought) => {
    setIsExpanding(true)
    setExpandingError('')
    setActiveAgentId(IDEA_EXPANSION_AGENT_ID)

    try {
      const result = await callAIAgent(
        `Expand this idea into features, user stories, MVP scope, future scope, risks, and next actions. Transcript: "${thought.transcript}". Summary: "${thought.summary}". Category: "${thought.category}".`,
        IDEA_EXPANSION_AGENT_ID
      )

      if (result?.session_id) {
        setSessionId(result.session_id)
      }

      setActiveAgentId(null)

      if (result?.success) {
        const data = parseAgentResult(result)
        const expansion: IdeaExpansion = {
          features: Array.isArray(data?.features) ? data.features : [],
          userStories: Array.isArray(data?.user_stories) ? data.user_stories : [],
          mvpScope: Array.isArray(data?.mvp_scope) ? data.mvp_scope : [],
          futureScope: Array.isArray(data?.future_scope) ? data.future_scope : [],
          risks: Array.isArray(data?.risks) ? data.risks : [],
          nextActions: Array.isArray(data?.next_actions) ? data.next_actions : [],
          timestamp: Date.now(),
        }

        setThoughts((prev) =>
          prev.map((t) => (t.id === thought.id ? { ...t, expansion } : t))
        )
      } else {
        setExpandingError(result?.error ?? 'Failed to expand idea. Please try again.')
      }
    } catch (err: any) {
      setExpandingError(err?.message ?? 'An unexpected error occurred.')
      setActiveAgentId(null)
    } finally {
      setIsExpanding(false)
      setActiveAgentId(null)
    }
  }, [])

  // ---- Category management ----
  const addCategory = useCallback(() => {
    const name = newCategoryName.trim()
    if (!name) return
    if (categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) return
    const newCat: CategoryItem = { id: generateId(), name, isDefault: false }
    setCategories((prev) => [...prev, newCat])
    setNewCategoryName('')
    setShowAddCategory(false)
  }, [newCategoryName, categories])

  const deleteCategory = useCallback((id: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== id))
  }, [])

  const saveEditCategory = useCallback((id: string) => {
    const name = editCategoryName.trim()
    if (!name) return
    setCategories((prev) =>
      prev.map((c) => (c.id === id ? { ...c, name } : c))
    )
    setEditingCategoryId(null)
    setEditCategoryName('')
  }, [editCategoryName])

  // ---- Delete thought ----
  const deleteThought = useCallback((id: string) => {
    setThoughts((prev) => prev.filter((t) => t.id !== id))
    setDetailThoughtId(null)
    setShowDeleteConfirm(null)
  }, [])

  // ---- Export ----
  const exportThoughts = useCallback(() => {
    const dataStr = JSON.stringify(displayThoughts, null, 2)
    const blob = new Blob([dataStr], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `voice-ideas-export-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }, [displayThoughts])

  // ---- Clear all ----
  const clearAllData = useCallback(() => {
    setThoughts([])
    setCategories(DEFAULT_CATEGORIES)
    setShowClearConfirm(false)
    try {
      localStorage.removeItem(STORAGE_KEY_THOUGHTS)
      localStorage.removeItem(STORAGE_KEY_CATEGORIES)
    } catch {
      // ignore
    }
  }, [])

  // ---- Copy handler ----
  const handleCopy = useCallback((text: string, id: string) => {
    copyToClipboard(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }, [])

  // ---- Cleanup on unmount ----
  useEffect(() => {
    return () => {
      if (recognitionRef.current) recognitionRef.current.stop()
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [])

  // ---- RENDER: Thought Detail ----
  if (detailThought) {
    const currentExpansion = detailThought.expansion
      ?? thoughts.find((t) => t.id === detailThought.id)?.expansion

    return (
      <div className="min-h-screen bg-background flex flex-col">
        {/* Header */}
        <div className="flex items-center gap-3 p-4 border-b border-border">
          <button
            onClick={() => setDetailThoughtId(null)}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-secondary text-foreground transition-colors hover:bg-muted"
          >
            <FiChevronLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <Badge variant="secondary" className="bg-[hsl(36,60%,31%)] text-[hsl(35,20%,95%)] border-none text-xs font-sans flex-shrink-0">
              {detailThought.category}
            </Badge>
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <FiClock className="w-3 h-3" />
              {getRelativeTime(detailThought.timestamp)}
            </span>
          </div>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-4 pb-24 space-y-4">
            {/* Title */}
            <h1 className="font-serif font-semibold text-xl tracking-wide text-foreground">
              {detailThought.suggestedTitle || detailThought.transcript.slice(0, 60)}
            </h1>

            {/* Confidence */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Confidence:</span>
              <div className="h-1.5 w-24 bg-secondary rounded-full overflow-hidden">
                <div
                  className="h-full bg-[hsl(36,60%,31%)] rounded-full transition-all duration-500"
                  style={{ width: `${(detailThought.confidenceScore ?? 0) * 100}%` }}
                />
              </div>
              <span className="text-xs text-muted-foreground">
                {((detailThought.confidenceScore ?? 0) * 100).toFixed(0)}%
              </span>
            </div>

            {/* Intent flags */}
            {Array.isArray(detailThought.intentFlags) && detailThought.intentFlags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {detailThought.intentFlags.map((flag, i) => (
                  <Badge key={i} variant="outline" className="text-xs font-sans border-border text-muted-foreground">
                    {flag}
                  </Badge>
                ))}
              </div>
            )}

            {/* Transcript */}
            <Card className="bg-card border-border">
              <CardHeader className="pb-2 pt-4 px-4">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-serif font-semibold tracking-wide text-foreground">Transcript</CardTitle>
                  <button
                    onClick={() => handleCopy(detailThought.transcript, 'transcript-' + detailThought.id)}
                    className="w-8 h-8 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                  >
                    {copiedId === 'transcript-' + detailThought.id ? <FiCheck className="w-4 h-4 text-green-400" /> : <FiCopy className="w-4 h-4" />}
                  </button>
                </div>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <p className="text-sm text-muted-foreground leading-relaxed">{detailThought.transcript}</p>
              </CardContent>
            </Card>

            {/* Summary */}
            <Card className="bg-card border-border">
              <CardHeader className="pb-2 pt-4 px-4">
                <CardTitle className="text-sm font-serif font-semibold tracking-wide text-foreground">Summary</CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <div className="text-sm text-muted-foreground leading-relaxed">
                  {renderMarkdown(detailThought.summary ?? '')}
                </div>
              </CardContent>
            </Card>

            {/* Brew / Expand Button */}
            {!currentExpansion && (
              <Button
                onClick={() => expandIdea(detailThought)}
                disabled={isExpanding}
                variant="outline"
                className="w-full border-[hsl(36,60%,31%)] text-[hsl(36,60%,31%)] hover:bg-[hsl(36,60%,31%)]/10 font-serif tracking-wide"
              >
                {isExpanding ? (
                  <>
                    <div className="w-4 h-4 border-2 border-[hsl(36,60%,31%)] border-t-transparent rounded-full animate-spin mr-2" />
                    Brewing...
                  </>
                ) : (
                  <>
                    <FiCoffee className="w-4 h-4 mr-2" />
                    Brew / Expand Idea
                  </>
                )}
              </Button>
            )}

            {/* Expanding loading */}
            {isExpanding && <SkeletonBlock />}

            {/* Expanding error */}
            {expandingError && (
              <div className="flex items-start gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg">
                <FiAlertCircle className="w-4 h-4 text-destructive mt-0.5 flex-shrink-0" />
                <p className="text-sm text-destructive">{expandingError}</p>
              </div>
            )}

            {/* Expansion content */}
            {currentExpansion && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 pt-2">
                  <FiCoffee className="w-4 h-4 text-[hsl(36,60%,31%)]" />
                  <h2 className="font-serif font-semibold text-base tracking-wide text-foreground">Idea Expansion</h2>
                </div>

                <ExpansionSection title="Features" items={currentExpansion.features} />
                <ExpansionSection title="User Stories" items={currentExpansion.userStories} />
                <ExpansionSection title="MVP Scope" items={currentExpansion.mvpScope} />
                <ExpansionSection title="Future Scope" items={currentExpansion.futureScope} />
                <ExpansionSection title="Risks & Assumptions" items={currentExpansion.risks} />
                <ExpansionSection title="Next Actions" items={currentExpansion.nextActions} />
              </div>
            )}

            {/* Agent Status */}
            <AgentStatusSection activeAgentId={activeAgentId} />

            {/* Agent Activity Panel */}
            {sessionId && (
              <div className="mt-4">
                <button
                  onClick={() => setShowAgentPanel(!showAgentPanel)}
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors mb-2 flex items-center gap-1"
                >
                  {showAgentPanel ? 'Hide' : 'Show'} Agent Activity
                </button>
                {showAgentPanel && (
                  <AgentActivityPanel {...agentActivity} className="border border-border rounded-lg" />
                )}
              </div>
            )}

            {/* Delete */}
            {!showSampleData && (
              <div className="pt-4">
                <Button
                  variant="outline"
                  className="w-full border-destructive text-destructive hover:bg-destructive/10 font-serif tracking-wide"
                  onClick={() => setShowDeleteConfirm(detailThought.id)}
                >
                  <FiTrash2 className="w-4 h-4 mr-2" />
                  Delete Thought
                </Button>
              </div>
            )}
          </div>
        </ScrollArea>

        {/* Delete confirmation */}
        <Dialog open={!!showDeleteConfirm} onOpenChange={() => setShowDeleteConfirm(null)}>
          <DialogContent className="bg-card border-border text-foreground max-w-sm">
            <DialogHeader>
              <DialogTitle className="font-serif tracking-wide">Delete Thought</DialogTitle>
              <DialogDescription className="text-muted-foreground">
                This action cannot be undone. This thought and any expansion data will be permanently deleted.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setShowDeleteConfirm(null)} className="border-border text-foreground">
                Cancel
              </Button>
              <Button variant="destructive" onClick={() => showDeleteConfirm && deleteThought(showDeleteConfirm)}>
                Delete
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    )
  }

  // ---- RENDER: Record Modal ----
  const renderRecordModal = () => {
    if (!showRecordModal) return null
    return (
      <div className="fixed inset-0 z-50 bg-background flex flex-col">
        {/* Close */}
        <div className="flex items-center justify-between p-4">
          <h2 className="font-serif font-semibold text-lg tracking-wide text-foreground">Record Thought</h2>
          <button
            onClick={() => {
              if (isRecording) stopRecording()
              setShowRecordModal(false)
              setTranscript('')
              setInterimTranscript('')
              setRecordingError('')
              setProcessingError('')
              setRecordingSeconds(0)
            }}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-secondary text-foreground transition-colors hover:bg-muted"
          >
            <FiX className="w-5 h-5" />
          </button>
        </div>

        <ScrollArea className="flex-1">
          <div className="flex flex-col items-center px-6 pt-8 pb-24">
            {/* Timer */}
            <p className="font-mono text-3xl text-foreground mb-8 tracking-widest">
              {formatTimer(recordingSeconds)}
            </p>

            {/* Record button */}
            <div className="relative mb-8">
              {isRecording && (
                <>
                  <div className="absolute inset-0 rounded-full bg-red-500/30 animate-pulse-ring" />
                  <div className="absolute -inset-2 rounded-full bg-red-500/20 animate-pulse-ring" style={{ animationDelay: '0.3s' }} />
                </>
              )}
              <button
                onClick={isRecording ? stopRecording : startRecording}
                disabled={isProcessing}
                className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 shadow-lg ${isRecording ? 'bg-red-500 shadow-red-500/30 hover:bg-red-600' : 'bg-[hsl(36,60%,31%)] shadow-[hsl(36,60%,31%)]/30 hover:bg-[hsl(36,60%,35%)]'}`}
              >
                <FiMic className="w-8 h-8 text-[hsl(35,20%,95%)]" />
              </button>
            </div>

            <p className="text-sm text-muted-foreground mb-6">
              {isRecording ? 'Listening... tap to stop' : transcript ? 'Edit your transcript below' : 'Tap the microphone to start recording'}
            </p>

            {/* Error */}
            {recordingError && (
              <div className="flex items-start gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg mb-4 w-full max-w-md">
                <FiAlertCircle className="w-4 h-4 text-destructive mt-0.5 flex-shrink-0" />
                <p className="text-sm text-destructive">{recordingError}</p>
              </div>
            )}

            {/* Interim transcript */}
            {isRecording && interimTranscript && (
              <div className="w-full max-w-md mb-4">
                <p className="text-sm text-muted-foreground/60 italic px-1">{interimTranscript}</p>
              </div>
            )}

            {/* Editable transcript */}
            <div className="w-full max-w-md space-y-4">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block font-sans">Transcript</Label>
                <Textarea
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  placeholder="Your voice transcript will appear here, or type your thought manually..."
                  rows={6}
                  className="bg-input border-border text-foreground placeholder:text-muted-foreground/50 resize-none"
                />
              </div>

              {/* Category selector */}
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block font-sans">Category</Label>
                <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                  <SelectTrigger className="bg-input border-border text-foreground">
                    <SelectValue placeholder="Auto-detect" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover border-border text-foreground">
                    <SelectItem value="auto-detect">Auto-detect</SelectItem>
                    {categories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Processing error */}
              {processingError && (
                <div className="flex items-start gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg">
                  <FiAlertCircle className="w-4 h-4 text-destructive mt-0.5 flex-shrink-0" />
                  <p className="text-sm text-destructive">{processingError}</p>
                </div>
              )}

              {/* Processing skeleton */}
              {isProcessing && (
                <Card className="bg-card border-border">
                  <CardContent className="p-0">
                    <div className="flex items-center gap-3 p-4">
                      <div className="w-5 h-5 border-2 border-[hsl(36,60%,31%)] border-t-transparent rounded-full animate-spin flex-shrink-0" />
                      <p className="text-sm text-muted-foreground">Processing your thought...</p>
                    </div>
                    <SkeletonBlock />
                  </CardContent>
                </Card>
              )}

              {/* Save button */}
              <Button
                onClick={() => processTranscript(transcript)}
                disabled={isProcessing || (!transcript.trim() && !interimTranscript.trim())}
                className="w-full bg-[hsl(36,60%,31%)] text-[hsl(35,20%,95%)] hover:bg-[hsl(36,60%,35%)] font-serif tracking-wide text-base py-5"
              >
                {isProcessing ? (
                  <>
                    <div className="w-4 h-4 border-2 border-[hsl(35,20%,95%)] border-t-transparent rounded-full animate-spin mr-2" />
                    Processing...
                  </>
                ) : (
                  'Save Thought'
                )}
              </Button>
            </div>
          </div>
        </ScrollArea>
      </div>
    )
  }

  // ---- RENDER: Home / Timeline ----
  const renderHome = () => (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 pt-4 pb-2">
        <div className="flex items-center justify-between mb-4">
          <h1 className="font-serif font-semibold text-xl tracking-wide text-foreground">Voice Ideas</h1>
          <div className="flex items-center gap-2">
            <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground font-sans">Sample Data</Label>
            <Switch
              id="sample-toggle"
              checked={showSampleData}
              onCheckedChange={setShowSampleData}
              className="data-[state=checked]:bg-[hsl(36,60%,31%)]"
            />
          </div>
        </div>

        {/* Search */}
        <div className="relative mb-3">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search thoughts..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 bg-input border-border text-foreground placeholder:text-muted-foreground/50"
          />
        </div>

        {/* Category filter chips */}
        <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none -mx-4 px-4">
          {allCategoryNames.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveFilter(cat)}
              className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-sans transition-all duration-200 ${activeFilter === cat ? 'bg-[hsl(36,60%,31%)] text-[hsl(35,20%,95%)]' : 'bg-secondary text-muted-foreground hover:bg-muted'}`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <Separator className="bg-border" />

      {/* Thought list */}
      <ScrollArea className="flex-1">
        <div className="p-4 space-y-3 pb-32">
          {filteredThoughts.length === 0 ? (
            <EmptyTimeline />
          ) : (
            filteredThoughts.map((thought) => (
              <ThoughtCard
                key={thought.id}
                thought={thought}
                onClick={() => setDetailThoughtId(thought.id)}
              />
            ))
          )}

          {/* Agent status (collapsed) */}
          <AgentStatusSection activeAgentId={activeAgentId} />

          {/* Agent Activity Panel */}
          {sessionId && (
            <div className="mt-2">
              <button
                onClick={() => setShowAgentPanel(!showAgentPanel)}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors mb-2 flex items-center gap-1"
              >
                {showAgentPanel ? 'Hide' : 'Show'} Agent Activity
              </button>
              {showAgentPanel && (
                <AgentActivityPanel {...agentActivity} className="border border-border rounded-lg" />
              )}
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  )

  // ---- RENDER: Settings ----
  const renderSettings = () => (
    <div className="flex flex-col h-full">
      <div className="px-4 pt-4 pb-2">
        <h1 className="font-serif font-semibold text-xl tracking-wide text-foreground mb-1">Settings</h1>
        <p className="text-sm text-muted-foreground">Manage categories and data</p>
      </div>

      <Separator className="bg-border" />

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-6 pb-32">
          {/* User */}
          <Card className="bg-card border-border">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
                <span className="text-base font-serif font-semibold text-foreground">G</span>
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Guest User</p>
                <p className="text-xs text-muted-foreground">Local storage mode</p>
              </div>
            </CardContent>
          </Card>

          {/* Categories */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-serif font-semibold text-base tracking-wide text-foreground">Categories</h2>
              <button
                onClick={() => setShowAddCategory(true)}
                className="flex items-center gap-1 text-xs text-[hsl(36,60%,31%)] hover:text-[hsl(36,60%,40%)] transition-colors font-sans"
              >
                <FiPlus className="w-3.5 h-3.5" />
                Add Category
              </button>
            </div>

            {/* Add category inline */}
            {showAddCategory && (
              <Card className="bg-card border-border mb-3">
                <CardContent className="p-3 flex items-center gap-2">
                  <Input
                    placeholder="Category name"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && addCategory()}
                    className="bg-input border-border text-foreground placeholder:text-muted-foreground/50 flex-1"
                    autoFocus
                  />
                  <button onClick={addCategory} className="w-8 h-8 flex items-center justify-center rounded-md bg-[hsl(36,60%,31%)] text-[hsl(35,20%,95%)] hover:bg-[hsl(36,60%,35%)] transition-colors">
                    <FiCheck className="w-4 h-4" />
                  </button>
                  <button onClick={() => { setShowAddCategory(false); setNewCategoryName('') }} className="w-8 h-8 flex items-center justify-center rounded-md bg-secondary text-muted-foreground hover:bg-muted transition-colors">
                    <FiX className="w-4 h-4" />
                  </button>
                </CardContent>
              </Card>
            )}

            <div className="space-y-1.5">
              {categories.map((cat) => (
                <Card key={cat.id} className="bg-card border-border">
                  <CardContent className="p-3 flex items-center justify-between">
                    {editingCategoryId === cat.id ? (
                      <div className="flex items-center gap-2 flex-1">
                        <Input
                          value={editCategoryName}
                          onChange={(e) => setEditCategoryName(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && saveEditCategory(cat.id)}
                          className="bg-input border-border text-foreground h-8 text-sm flex-1"
                          autoFocus
                        />
                        <button onClick={() => saveEditCategory(cat.id)} className="w-7 h-7 flex items-center justify-center rounded-md text-green-400 hover:bg-secondary transition-colors">
                          <FiCheck className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => { setEditingCategoryId(null); setEditCategoryName('') }} className="w-7 h-7 flex items-center justify-center rounded-md text-muted-foreground hover:bg-secondary transition-colors">
                          <FiX className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          {cat.isDefault && <FiLock className="w-3 h-3 text-muted-foreground flex-shrink-0" />}
                          <span className="text-sm text-foreground">{cat.name}</span>
                        </div>
                        {!cat.isDefault && (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => { setEditingCategoryId(cat.id); setEditCategoryName(cat.name) }}
                              className="w-7 h-7 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                            >
                              <FiEdit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => deleteCategory(cat.id)}
                              className="w-7 h-7 flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-secondary transition-colors"
                            >
                              <FiTrash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          {/* Export */}
          <div>
            <h2 className="font-serif font-semibold text-base tracking-wide text-foreground mb-3">Data</h2>
            <div className="space-y-2">
              <Button
                onClick={exportThoughts}
                variant="outline"
                className="w-full border-border text-foreground hover:bg-secondary font-serif tracking-wide"
              >
                <FiDownload className="w-4 h-4 mr-2" />
                Export All Thoughts
              </Button>
              <Button
                onClick={() => setShowClearConfirm(true)}
                variant="outline"
                className="w-full border-destructive text-destructive hover:bg-destructive/10 font-serif tracking-wide"
              >
                <FiTrash2 className="w-4 h-4 mr-2" />
                Clear All Data
              </Button>
            </div>
          </div>

          {/* Agent Status */}
          <AgentStatusSection activeAgentId={activeAgentId} />
        </div>
      </ScrollArea>

      {/* Clear confirmation */}
      <Dialog open={showClearConfirm} onOpenChange={setShowClearConfirm}>
        <DialogContent className="bg-card border-border text-foreground max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif tracking-wide">Clear All Data</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              This will permanently delete all your thoughts and custom categories. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowClearConfirm(false)} className="border-border text-foreground">
              Cancel
            </Button>
            <Button variant="destructive" onClick={clearAllData}>
              Clear All
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )

  // ---- MAIN LAYOUT ----
  return (
    <div className="min-h-screen bg-background flex flex-col relative" style={{ maxHeight: '100dvh', height: '100dvh' }}>
      {/* Active screen */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {activeTab === 'home' && renderHome()}
        {activeTab === 'settings' && renderSettings()}
      </div>

      {/* FAB - Record button (only on home tab) */}
      {activeTab === 'home' && (
        <button
          onClick={() => setShowRecordModal(true)}
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 w-14 h-14 rounded-full bg-[hsl(36,60%,31%)] text-[hsl(35,20%,95%)] shadow-lg shadow-[hsl(36,60%,31%)]/30 flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-xl hover:shadow-[hsl(36,60%,31%)]/40 active:scale-95"
        >
          <FiMic className="w-6 h-6" />
        </button>
      )}

      {/* Bottom tab bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-card border-t border-border">
        <div className="flex items-center justify-around h-16 max-w-lg mx-auto px-4">
          <button
            onClick={() => setActiveTab('home')}
            className={`flex flex-col items-center gap-1 py-2 px-4 transition-colors ${activeTab === 'home' ? 'text-[hsl(36,60%,31%)]' : 'text-muted-foreground hover:text-foreground'}`}
          >
            <FiHome className="w-5 h-5" />
            <span className="text-[10px] font-sans font-medium">Home</span>
          </button>

          <button
            onClick={() => setShowRecordModal(true)}
            className="flex flex-col items-center gap-1 py-1 px-4"
          >
            <div className="w-11 h-11 rounded-full bg-[hsl(36,60%,31%)] flex items-center justify-center shadow-md shadow-[hsl(36,60%,31%)]/20 -mt-4">
              <FiMic className="w-5 h-5 text-[hsl(35,20%,95%)]" />
            </div>
            <span className="text-[10px] font-sans font-medium text-[hsl(36,60%,31%)]">Record</span>
          </button>

          <button
            onClick={() => setActiveTab('settings')}
            className={`flex flex-col items-center gap-1 py-2 px-4 transition-colors ${activeTab === 'settings' ? 'text-[hsl(36,60%,31%)]' : 'text-muted-foreground hover:text-foreground'}`}
          >
            <FiSettings className="w-5 h-5" />
            <span className="text-[10px] font-sans font-medium">Settings</span>
          </button>
        </div>
      </div>

      {/* Record modal overlay */}
      {renderRecordModal()}
    </div>
  )
}
