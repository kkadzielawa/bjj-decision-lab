import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ResponseList, type ResponseOption } from './ResponseList'

const options: ResponseOption[] = [
  {
    id: 'hip-bump',
    description: 'Create a stable base before turning.',
    executionNotes: '',
    technique: { name: 'Hip bump sweep', category: 'SWEEP' },
    reaction: { id: 'post', name: 'Opponent posts a hand' },
    prerequisites: [{ id: 'base', name: 'Stable base' }],
    destination: { name: 'Mount top' },
  },
  {
    id: 'armbar',
    description: 'Control the far arm.',
    executionNotes: '',
    technique: { name: 'Armbar', category: 'SUBMISSION' },
    reaction: null,
    prerequisites: [],
    destination: { name: 'Submission control' },
  },
]

describe('ResponseList', () => {
  it('filters by the selected reaction and reports the actual transition identifier', () => {
    const onChoose = vi.fn()
    render(<ResponseList transitions={options} reactionId="post" onChoose={onChoose} />)
    expect(screen.queryByRole('button', { name: /Armbar/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Hip bump sweep/ }))
    expect(onChoose).toHaveBeenCalledWith('hip-bump')
  })
})
