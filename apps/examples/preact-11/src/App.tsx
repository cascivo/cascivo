import { Badge, Button, Modal } from '@cascivo/react'
import { useSignals } from '@preact/signals-react/runtime'
import { count, modalOpen } from './store'

export default function App() {
  // Subscribe this component to the store signals it reads below.
  useSignals()
  return (
    <main>
      <h1>cascivo on Preact 11</h1>
      <Button
        onClick={() => {
          count.value += 1
        }}
      >
        Increment
      </Button>
      <Badge>{`Count: ${count.value}`}</Badge>
      <Button
        variant="secondary"
        onClick={() => {
          modalOpen.value = true
        }}
      >
        Open dialog
      </Button>
      <Modal
        open={modalOpen.value}
        title="Hello from Preact 11"
        onClose={() => {
          modalOpen.value = false
        }}
      >
        <p>The dialog is cascivo's, the state is a Preact signal.</p>
      </Modal>
    </main>
  )
}
