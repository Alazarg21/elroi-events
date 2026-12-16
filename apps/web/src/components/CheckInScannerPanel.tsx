
import { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { BrowserMultiFormatReader } from '@zxing/browser'
import type { IScannerControls } from '@zxing/browser'
import {
  Camera,
  CameraOff,
  CheckCircle2,
  RefreshCw,
  ScanLine,
  SwitchCamera,
  XCircle,
} from 'lucide-react'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

type AuthorizedEvent = {
  id: string
  title: string
  startsAt: string
  endsAt: string
  timezone: string
  venue?: { name: string; city: string | null } | null
  organizer?: { name: string } | null
}

type ScanResult = {
  success: boolean
  message: string
  checkIn?: {
    ticketCode: string
    event: string
    ticketType: string
    attendee: string
    checkedAt: string
  }
}

type Props = {
  accessToken: string | null
}

const formatDate = (value: string) =>
  new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Addis_Ababa',
  }).format(new Date(value))

export default function CheckInScannerPanel({ accessToken }: Props) {
  const [events, setEvents] = useState<AuthorizedEvent[]>([])
  const [selectedEventId, setSelectedEventId] = useState('')
  const [loadingEvents, setLoadingEvents] = useState(true)
  const [cameraActive, setCameraActive] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [manualToken, setManualToken] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [result, setResult] = useState<ScanResult | null>(null)

  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([])
  const [activeCameraId, setActiveCameraId] = useState('')

  const videoRef = useRef<HTMLVideoElement>(null)
  const controlsRef = useRef<IScannerControls | null>(null)
  const readerRef = useRef<BrowserMultiFormatReader | null>(null)
  const processingRef = useRef(false)

  const stopCamera = useCallback(() => {
    controlsRef.current?.stop()
    controlsRef.current = null
    readerRef.current = null

    if (videoRef.current) {
      videoRef.current.pause()
      videoRef.current.srcObject = null
    }

    setCameraActive(false)
    setActiveCameraId('')
  }, [])

  const loadEvents = useCallback(async () => {
    if (!accessToken) {
      setEvents([])
      setLoadingEvents(false)
      return
    }

    setLoadingEvents(true)
    setError('')

    try {
      const response = await axios.get<AuthorizedEvent[]>(
        `${API_URL}/check-ins/events`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      )

      const availableEvents = Array.isArray(response.data) ? response.data : []
      setEvents(availableEvents)

      setSelectedEventId((current) =>
        availableEvents.some((event) => event.id === current)
          ? current
          : availableEvents[0]?.id ?? '',
      )
    } catch (err) {
      setEvents([])
      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.message || 'Could not load your authorized events.'
          : 'Could not load your authorized events.',
      )
    } finally {
      setLoadingEvents(false)
    }
  }, [accessToken])

  useEffect(() => {
    void loadEvents()
  }, [loadEvents])

  useEffect(() => {
    return () => {
      controlsRef.current?.stop()
      controlsRef.current = null
      readerRef.current = null
    }
  }, [])

  const submitToken = useCallback(async (rawToken: string) => {
    const qrToken = rawToken.trim()

    if (!selectedEventId) {
      setError('Select an event before scanning a ticket.')
      return
    }

    if (!/^[A-Za-z0-9_-]{43}$/.test(qrToken)) {
      setError('This does not look like a valid Elroi ticket QR token.')
      return
    }

    if (!accessToken || processingRef.current) return

    processingRef.current = true
    setProcessing(true)
    setError('')
    setNotice('')
    setResult(null)
    stopCamera()

    try {
      const response = await axios.post<ScanResult>(
        `${API_URL}/check-ins/scan`,
        { eventId: selectedEventId, qrToken },
        { headers: { Authorization: `Bearer ${accessToken}` } },
      )

      setResult(response.data)
      setNotice(response.data.message || 'Ticket checked in successfully.')
      setManualToken('')
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? err.response?.data?.message || 'Ticket validation failed.'
          : 'Ticket validation failed.',
      )
    } finally {
      processingRef.current = false
      setProcessing(false)
    }
  }, [accessToken, selectedEventId, stopCamera])

  const startCamera = async (
    requestedDeviceId?: string,
    restarting = false,
  ) => {
    if (
      !videoRef.current ||
      !selectedEventId ||
      (cameraActive && !restarting) ||
      processing
    ) return

    setError('')
    setNotice('')
    setResult(null)

    try {
      let devices = cameraDevices
      let deviceId = requestedDeviceId

      // Ask for camera permission first so device labels become available.
      if (!deviceId && devices.length === 0) {
        const permissionStream = await navigator.mediaDevices.getUserMedia({
          video: true,
        })

        permissionStream.getTracks().forEach((track) => track.stop())

        devices = (await navigator.mediaDevices.enumerateDevices())
          .filter((device) => device.kind === 'videoinput')

        setCameraDevices(devices)

        // Prefer the rear camera when the browser identifies it.
        const backCamera = devices.find((device) =>
          /back|rear|environment|world/i.test(device.label),
        )

        deviceId = backCamera?.deviceId || devices[0]?.deviceId
      }

      const reader = new BrowserMultiFormatReader()
      readerRef.current = reader

      const controls = await reader.decodeFromVideoDevice(
        deviceId || undefined,
        videoRef.current,
        (decoded) => {
          if (decoded && !processingRef.current) {
            void submitToken(decoded.getText())
          }
        },
      )

      const video = videoRef.current

      if (video) {
        video.muted = true
        video.autoplay = true
        video.playsInline = true

        try {
          await video.play()
        } catch (playError) {
          console.error('Camera video playback failed:', playError)
        }
      }

      if (readerRef.current === reader) {
        controlsRef.current = controls
        setActiveCameraId(deviceId || '')
        setCameraActive(true)
      } else {
        controls.stop()
      }
    } catch (err) {
      stopCamera()
      setError(
        err instanceof Error
          ? `Could not start the camera: ${err.message}`
          : 'Could not start the camera. Check camera permission and try again.',
      )
    }
  }

  const switchCamera = () => {
    if (cameraDevices.length < 2 || processing) return

    const currentIndex = cameraDevices.findIndex(
      (device) => device.deviceId === activeCameraId,
    )

    const nextIndex = currentIndex < 0
      ? 0
      : (currentIndex + 1) % cameraDevices.length

    const nextCamera = cameraDevices[nextIndex]

    stopCamera()
    void startCamera(nextCamera.deviceId, true)
  }

  const selectedEvent = events.find((event) => event.id === selectedEventId)

  return (
    <section className="scanner-page">
      <div className="scanner-heading">
        <div>
          <span className="scanner-eyebrow">EVENT OPERATIONS</span>
          <h1>Ticket check-in</h1>
          <p>Scan a customer's ticket QR code to validate and check them in.</p>
        </div>

        <button
          type="button"
          className="scanner-refresh"
          onClick={() => void loadEvents()}
          disabled={loadingEvents}
        >
          <RefreshCw size={16} />
          Refresh events
        </button>
      </div>

      <div className="scanner-card">
        <label className="scanner-label" htmlFor="scanner-event">
          Select event
        </label>

        <select
          id="scanner-event"
          className="scanner-event-select"
          value={selectedEventId}
          onChange={(event) => {
            stopCamera()
            setSelectedEventId(event.target.value)
            setError('')
            setNotice('')
            setResult(null)
          }}
          disabled={loadingEvents || events.length === 0 || processing}
        >
          {loadingEvents ? (
            <option value="">Loading events...</option>
          ) : events.length === 0 ? (
            <option value="">No authorized events</option>
          ) : (
            events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title}
              </option>
            ))
          )}
        </select>

        {selectedEvent && (
          <div className="scanner-event-info">
            <strong>{selectedEvent.title}</strong>
            <span>{formatDate(selectedEvent.startsAt)}</span>
            {selectedEvent.venue && (
              <span>
                {selectedEvent.venue.name}
                {selectedEvent.venue.city ? ` · ${selectedEvent.venue.city}` : ''}
              </span>
            )}
          </div>
        )}

        {events.length > 0 ? (
          <>
            <div className="scanner-camera-area">
              <video
                ref={videoRef}
                className="scanner-video"
                autoPlay
                muted
                playsInline
                controls={false}
              />

              {!cameraActive && (
                <div className="scanner-camera-placeholder">
                  <ScanLine size={42} />
                  <strong>Camera scanner</strong>
                  <span>Position the ticket QR code inside the camera view.</span>
                </div>
              )}
            </div>

            <div className="scanner-camera-actions">
              {!cameraActive ? (
                <button
                  type="button"
                  className="scanner-primary-button"
                  onClick={() => void startCamera()}
                  disabled={!selectedEventId || processing}
                >
                  <Camera size={18} />
                  Start camera
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="scanner-secondary-button"
                    onClick={stopCamera}
                  >
                    <CameraOff size={18} />
                    Stop camera
                  </button>

                  {cameraDevices.length > 1 && (
                    <button
                      type="button"
                      className="scanner-primary-button"
                      onClick={switchCamera}
                      disabled={processing}
                    >
                      <SwitchCamera size={18} />
                      Switch camera
                    </button>
                  )}
                </>
              )}
            </div>

            <p className="scanner-help">
              Camera access requires HTTPS or localhost. Allow camera permission
              when your browser asks.
            </p>

            <div className="scanner-divider">
              <span>OR ENTER QR TOKEN MANUALLY</span>
            </div>

            <form
              className="scanner-manual-form"
              onSubmit={(event) => {
                event.preventDefault()
                void submitToken(manualToken)
              }}
            >
              <label className="scanner-label" htmlFor="scanner-token">
                Ticket QR token
              </label>

              <input
                id="scanner-token"
                type="text"
                value={manualToken}
                onChange={(event) => setManualToken(event.target.value)}
                placeholder="Paste the 43-character QR token"
                autoComplete="off"
                disabled={processing}
              />

              <button
                type="submit"
                className="scanner-primary-button"
                disabled={processing || !manualToken.trim() || !selectedEventId}
              >
                {processing ? 'Validating...' : 'Validate ticket'}
              </button>
            </form>
          </>
        ) : (
          !loadingEvents && (
            <div className="scanner-empty">
              <ScanLine size={30} />
              <strong>No check-in events available</strong>
              <p>
                You need to be an active event owner, manager, event manager,
                or check-in staff member to access ticket scanning.
              </p>
            </div>
          )
        )}
      </div>

      {processing && (
        <div className="scanner-status scanner-status-loading">
          Validating ticket...
        </div>
      )}

      {error && (
        <div className="scanner-status scanner-status-error">
          <XCircle size={19} />
          <span>{error}</span>
        </div>
      )}

      {notice && result?.checkIn && (
        <div className="scanner-result scanner-result-success">
          <div className="scanner-result-heading">
            <CheckCircle2 size={24} />
            <div>
              <strong>Check-in successful</strong>
              <span>{notice}</span>
            </div>
          </div>

          <div className="scanner-result-details">
            <div><span>Attendee</span><strong>{result.checkIn.attendee || 'Not specified'}</strong></div>
            <div><span>Ticket code</span><strong>{result.checkIn.ticketCode}</strong></div>
            <div><span>Event</span><strong>{result.checkIn.event}</strong></div>
            <div><span>Ticket type</span><strong>{result.checkIn.ticketType}</strong></div>
            <div><span>Checked in</span><strong>{formatDate(result.checkIn.checkedAt)}</strong></div>
          </div>

          <button
            type="button"
            className="scanner-primary-button"
            onClick={() => {
              setResult(null)
              setNotice('')
              setError('')
              setManualToken('')
            }}
          >
            Scan next ticket
          </button>
        </div>
      )}
    </section>
  )
}
