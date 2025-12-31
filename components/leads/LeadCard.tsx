'use client'

import { ExternalLink, Check, X } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

interface Lead {
  id: string
  subreddit: string
  post_title: string
  post_author: string
  post_score: number
  post_url: string
  status: string
  intent_type?: string
  created_at: string
}

interface LeadCardProps {
  lead: Lead
  onSave: (id: string) => void
  onDismiss: (id: string) => void
  onOpen: (url: string) => void
}

export function LeadCard({ lead, onSave, onDismiss, onOpen }: LeadCardProps) {
  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  }

  const getStatusBadgeColor = () => {
    switch (lead.status) {
      case 'engaged':
        return 'bg-green-500/20 text-green-400'
      case 'converted':
        return 'bg-blue-500/20 text-blue-400'
      case 'archived':
        return 'bg-gray-500/20 text-gray-400'
      default:
        return 'bg-yellow-500/20 text-yellow-400'
    }
  }

  return (
    <Card className="bg-gray-900 border-gray-800 hover:border-gray-700 transition cursor-pointer group">
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-2">
          <span className="text-xs px-2 py-1 bg-blue-500/20 text-blue-400 rounded">
            r/{lead.subreddit}
          </span>
          <span className={`text-xs px-2 py-1 rounded ${getStatusBadgeColor()}`}>
            {lead.status === 'new' ? 'New' : lead.status.charAt(0).toUpperCase() + lead.status.slice(1)}
          </span>
        </div>
        
        {lead.intent_type && (
          <span className={`inline-block text-xs px-2 py-1 rounded mb-2 ${
            lead.intent_type === 'High Intent' 
              ? 'bg-green-500/20 text-green-400'
              : lead.intent_type === 'Pain Point'
              ? 'bg-orange-500/20 text-orange-400'
              : 'bg-gray-500/20 text-gray-400'
          }`}>
            {lead.intent_type}
          </span>
        )}
        
        <h3 
          className="text-sm font-medium mb-2 line-clamp-2 hover:text-blue-400 transition cursor-pointer"
          onClick={() => onOpen(lead.post_url)}
        >
          {lead.post_title}
        </h3>
        
        <div className="flex items-center justify-between text-xs text-gray-500 mb-3">
          <span>u/{lead.post_author}</span>
          <span>{formatDate(lead.created_at)}</span>
        </div>
        
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation()
              onOpen(lead.post_url)
            }}
            className="h-7 w-7 p-0 hover:bg-gray-800"
            title="Open in Reddit"
          >
            <ExternalLink className="w-3 h-3" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation()
              onSave(lead.id)
            }}
            className="h-7 w-7 p-0 hover:bg-gray-800"
            title="Save lead"
          >
            <Check className="w-3 h-3" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation()
              onDismiss(lead.id)
            }}
            className="h-7 w-7 p-0 hover:bg-gray-800"
            title="Dismiss lead"
          >
            <X className="w-3 h-3" />
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}


