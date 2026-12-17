import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import axios from 'axios'
import {
  ArrowRight,
  CalendarDays,
  Church,
  Clock3,
  GraduationCap,
  LayoutGrid,
  MapPin,
  Menu,
  Music2,
  PartyPopper,
  Phone,
  Presentation,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trophy,
  X,
} from 'lucide-react'
import './App.css'
import { useAuth } from './auth/AuthContext'
import { useLanguage } from './i18n/LanguageContext'
import AuthModal, { type AuthMode } from './components/AuthModal'
import ResetPasswordPage from './components/ResetPasswordPage'
import PurchasePanel from './components/PurchasePanel'
import PaymentReviewPanel from './components/PaymentReviewPanel'
import PaymentReportsPanel from './components/PaymentReportsPanel'
import MyTicketsPanel from './components/MyTicketsPanel'
import MyOrdersPanel from './components/MyOrdersPanel'
import ProfilePanel from './components/ProfilePanel'
import OrganizerDashboard from './components/OrganizerDashboard'
import MyEventsPanel from './components/MyEventsPanel'
import PendingEventsPanel from './components/PendingEventsPanel'
import OrganizerBankAccountsPanel from './components/OrganizerBankAccountsPanel'
import OrganizerTeamPanel from './components/OrganizerTeamPanel'
import CheckInScannerPanel from './components/CheckInScannerPanel'
import OrganizerRegistrationPanel from './components/OrganizerRegistrationPanel'
import OrganizerApplicationsPanel from './components/OrganizerApplicationsPanel'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

type Category = {
  id: string
  name: string
  slug?: string
  description?: string | null
}

type TicketType = {
  id: string
  name: string
  description?: string | null
  price: string | number
  minPerOrder: number
  maxPerOrder: number
  availableQuantity: number
  isSoldOut: boolean
  salesStatus: 'NOT_STARTED' | 'ON_SALE' | 'ENDED'
  isOnSale: boolean
}

type EventItem = {
  id: string
  title: string
  slug?: string
  description?: string | null
  startsAt: string
  endsAt?: string | null
  timezone?: string
  category?: Category | null
  venue?: {
    name?: string
    city?: string
    address?: string
  } | null
  organizer?: {
    name?: string
  } | null
  ticketTypes?: TicketType[]
}

type EventsResponse = {
  events: EventItem[]
  pagination?: {
    page: number
    limit: number
    total: number
    totalPages: number
    hasNextPage: boolean
    hasPreviousPage: boolean
  }
}

const formatDate = (date: string) =>
  new Intl.DateTimeFormat('en', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Africa/Addis_Ababa',
  }).format(new Date(date))

const formatTime = (date: string) =>
  new Intl.DateTimeFormat('en', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Africa/Addis_Ababa',
  }).format(new Date(date))


const getCategoryClass = (category?: string) => {
  const value = category?.toLowerCase() ?? ''

  if (value.includes('concert')) return 'concert'
  if (value.includes('sport')) return 'sport'
  if (value.includes('religious')) return 'religious'
  if (value.includes('conference')) return 'conference'
  if (value.includes('seminar')) return 'seminar'

  return 'private'
}

const getCategoryIcon = (name?: string, slug?: string) => {
  const value = `${slug ?? ''} ${name ?? ''}`.toLowerCase()

  if (value.includes('all')) return <LayoutGrid size={19} />
  if (value.includes('concert') || value.includes('music'))
    return <Music2 size={19} />
  if (value.includes('conference'))
    return <Presentation size={19} />
  if (value.includes('seminar') || value.includes('workshop'))
    return <GraduationCap size={19} />
  if (value.includes('religious') || value.includes('faith'))
    return <Church size={19} />
  if (value.includes('sport'))
    return <Trophy size={19} />
  if (value.includes('private') || value.includes('party'))
    return <PartyPopper size={19} />

  return <CalendarDays size={19} />
}

function App() {
  const [events, setEvents] = useState<EventItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [activeCategory, setActiveCategory] = useState('All events')
  const [categories, setCategories] = useState<Category[]>([])
  const [cityFilter, setCityFilter] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [sortOrder, setSortOrder] = useState<'upcoming' | 'newest'>('upcoming')
  const [page, setPage] = useState(1)

  const [pagination, setPagination] = useState({
    page: 1,
    limit: 12,
    total: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  })
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<AuthMode>('login')
  const [hasCheckInAccess, setHasCheckInAccess] = useState(false)
  const { user, accessToken, isAuthenticated, logout, refreshUser } = useAuth()
  const { language, setLanguage, t } = useLanguage()

  const canCreateEvent = Boolean(
    user?.organizerMemberships?.some(
      (membership) =>
        membership.status === 'ACTIVE' &&
        ['OWNER', 'MANAGER'].includes(membership.role) &&
        membership.organizer.status === 'VERIFIED',
    ),
  )

  const canManageBankAccounts = Boolean(
    user?.organizerMemberships?.some(
      (membership) =>
        membership.status === 'ACTIVE' &&
        membership.role === 'OWNER' &&
        membership.organizer.status === 'VERIFIED',
    ),
  )
  const canManageTeam = canManageBankAccounts


  const hasOrganizerPaymentAccess = Boolean(
    user?.organizerMemberships?.some(
      (membership) =>
        membership.status === 'ACTIVE' &&
        ['OWNER', 'PAYMENT_VERIFIER'].includes(membership.role),
    ),
  )

  const canViewPaymentReports = Boolean(
    user &&
      (
        user.roles.some((role) =>
          ['ADMIN', 'SUPER_ADMIN'].includes(role),
        ) ||
        hasOrganizerPaymentAccess
      ),
  )

  const canReviewPayments = Boolean(
    user &&
      (
        user.roles.some((role) =>
          ['SUPER_ADMIN', 'ADMIN', 'PAYMENT_VERIFIER'].includes(role),
        ) ||
        hasOrganizerPaymentAccess
      ),
  )

  const canModerateEvents = Boolean(
    user?.roles.some((role) =>
      ['SUPER_ADMIN', 'ADMIN', 'EVENT_MODERATOR'].includes(role),
    ),
  )
  const isCustomer = Boolean(user?.roles.includes('CUSTOMER'))

  const isSuperAdmin = Boolean(user?.roles.includes('SUPER_ADMIN'))

  const [activeView, setActiveView] = useState<
    | 'discover'
    | 'payments'
    | 'payment-reports'
    | 'tickets'
    | 'orders'
    | 'profile'
    | 'organizer-dashboard'
    | 'my-events'
    | 'bank-accounts'
    | 'team'
    | 'pending-events'
    | 'scanner'
    | 'organizer-registration'
    | 'organizer-applications'
  >('discover')

  // Check whether the current user can validate tickets.
  useEffect(() => {
    let cancelled = false

    const checkAccess = async () => {
      setHasCheckInAccess(false)

      if (!accessToken) return

      try {
        const response = await axios.get(
          `${API_URL}/check-ins/events`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          },
        )

        if (!cancelled) {
          setHasCheckInAccess(
            Array.isArray(response.data) && response.data.length > 0,
          )
        }
      } catch {
        if (!cancelled) {
          setHasCheckInAccess(false)
        }
      }
    }

    void checkAccess()

    return () => {
      cancelled = true
    }
  }, [accessToken])
  // Load event categories from the backend.
  useEffect(() => {
    let cancelled = false

    const loadCategories = async () => {
      try {
        const response = await axios.get<Category[]>(
          `${API_URL}/categories`,
        )

        if (!cancelled) {
          setCategories(response.data)
        }
      } catch {
        if (!cancelled) {
          setCategories([])
        }
      }
    }

    void loadCategories()

    return () => {
      cancelled = true
    }
  }, [])

  // Load events using server-side marketplace filters.
  useEffect(() => {
    let cancelled = false

    const loadEvents = async () => {
      setLoading(true)
      setError('')

      try {
        const selectedCategory = categories.find(
          (category) => category.name === activeCategory,
        )

        const response = await axios.get<EventsResponse | EventItem[]>(
          `${API_URL}/events`,
          {
            params: {
              limit: 12,
              page,
              sort: sortOrder,
              ...(searchTerm ? { search: searchTerm } : {}),
              ...(selectedCategory ? { categoryId: selectedCategory.id } : {}),
              ...(cityFilter.trim() ? { city: cityFilter.trim() } : {}),
              ...(fromDate ? { from: fromDate } : {}),
              ...(toDate ? { to: toDate } : {}),
            },
          },
        )

        const data = response.data
        const items = Array.isArray(data) ? data : data.events

        if (!cancelled) {
          setEvents(Array.isArray(items) ? items : [])

          if (!Array.isArray(data) && data.pagination) {
            setPagination(data.pagination)
          } else {
            const total = Array.isArray(items) ? items.length : 0

            setPagination({
              page: 1,
              limit: 12,
              total,
              totalPages: 1,
              hasNextPage: false,
              hasPreviousPage: false,
            })
          }
        }
      } catch {
        if (!cancelled) {
          setError(
            'We could not load events right now. Please check your connection and try again.',
          )
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void loadEvents()

    return () => {
      cancelled = true
    }
  }, [
    searchTerm,
    activeCategory,
    cityFilter,
    fromDate,
    toDate,
    sortOrder,
    page,
    refreshKey,
    categories,
  ])

  const visibleEvents = events

  const openEvent = async (event: EventItem) => {
    setSelectedEvent(event)
    setDetailLoading(true)
    setDetailError('')

    try {
      const identifier = event.slug || event.id
      const response = await axios.get<EventItem>(
        `${API_URL}/events/${encodeURIComponent(identifier)}`,
      )

      setSelectedEvent(response.data)
    } catch {
      setDetailError('Event details could not be loaded. Please try again.')
    } finally {
      setDetailLoading(false)
    }
  }

  const closeEvent = () => {
    setSelectedEvent(null)
    setDetailError('')
  }

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPage(1)
    setSearchTerm(searchInput.trim())
  }

  const clearFilters = () => {
    setActiveCategory('All events')
    setSearchInput('')
    setSearchTerm('')
    setCityFilter('')
    setFromDate('')
    setToDate('')
    setSortOrder('upcoming')
    setPage(1)
  }

  if (window.location.pathname === '/reset-password') {
    return <ResetPasswordPage />
  }

  return (
    <div className="site-shell">
      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="#" aria-label="Elroi Events home">
            <img
              src="/elroi-logo.png"
              alt="Elroi Events logo"
              className="site-logo"
            />
          </a>

          <nav className={`main-nav ${mobileMenuOpen ? 'nav-open' : ''}`}>
            <a
              className="nav-link active"
              href="#discover"
              onClick={() => {
                setActiveView('discover')
                setMobileMenuOpen(false)
              }}
            >
              {t('discover')}
            </a>
            <a
              className="nav-link"
              href="#categories"
              onClick={() => {
                setActiveView('discover')
                setMobileMenuOpen(false)
              }}
            >
              {t('categories')}
            </a>
            <a
              className="nav-link"
              href="#about"
              onClick={() => {
                setActiveView('discover')
                setMobileMenuOpen(false)
              }}
            >
              {t('aboutUs')}
            </a>
            {user?.roles.includes('CUSTOMER') && (
              <button
                className={`nav-link nav-button ${activeView === 'tickets' ? 'active' : ''}`}
                type="button"
                onClick={() => {
                  setActiveView('tickets')
                  setMobileMenuOpen(false)
                  setSelectedEvent(null)
                }}
              >
                {t('myTickets')}
              </button>
            )}
            {user?.roles.includes('CUSTOMER') && (
             <button
               className={`nav-link nav-button ${activeView === 'orders' ? 'active' : ''}`}
               type="button"
               onClick={() => {
                 setActiveView('orders')
                 setMobileMenuOpen(false)
                 setSelectedEvent(null)
               }}
             >
               {t('myOrders')}
             </button>
           )}
            {isCustomer && !canCreateEvent && (
              <button
                className={`nav-link nav-button ${activeView === 'organizer-registration' ? 'active' : ''}`}
                type="button"
                onClick={() => {
                  setActiveView('organizer-registration')
                  setMobileMenuOpen(false)
                  setSelectedEvent(null)
                }}
              >
                Become an Organizer
              </button>
            )}
            {canCreateEvent && (
              <button
                className={`nav-link nav-button ${activeView === 'my-events' ? 'active' : ''}`}
                type="button"
                onClick={() => {
                  setActiveView('my-events')
                  setMobileMenuOpen(false)
                  setSelectedEvent(null)
                }}
              >
                {t('myEvents')}
              </button>
            )}
            {hasCheckInAccess && (
              <button
                className={`nav-link nav-button ${activeView === 'scanner' ? 'active' : ''}`}
                type="button"
                onClick={() => {
                  setActiveView('scanner')
                  setMobileMenuOpen(false)
                  setSelectedEvent(null)
                }}
              >
                {t('ticketScanner')}
              </button>
            )}
            {canManageBankAccounts && (
              <button
                className={`nav-link nav-button ${activeView === 'bank-accounts' ? 'active' : ''}`}
                type="button"
                onClick={() => {
                  setActiveView('bank-accounts')
                  setMobileMenuOpen(false)
                  setSelectedEvent(null)
                }}
              >
                {t('bankAccounts')}
              </button>
            )}
            {canManageTeam && (
              <button
                className={`nav-link nav-button ${activeView === 'team' ? 'active' : ''}`}
                type="button"
                onClick={() => {
                  setActiveView('team')
                  setMobileMenuOpen(false)
                  setSelectedEvent(null)
                }}
              >
                {t('team')}
              </button>
            )}
            {canModerateEvents && (
              <button
                className={`nav-link nav-button ${activeView === 'pending-events' ? 'active' : ''}`}
                type="button"
                onClick={() => {
                  setActiveView('pending-events')
                  setMobileMenuOpen(false)
                  setSelectedEvent(null)
                }}
              >
                {t('pendingEvents')}
              </button>
            )}
            {isSuperAdmin && (
              <button
                className={`nav-link nav-button ${activeView === 'organizer-applications' ? 'active' : ''}`}
                type="button"
                onClick={() => {
                  setActiveView('organizer-applications')
                  setMobileMenuOpen(false)
                  setSelectedEvent(null)
                }}
              >
                Organizer Applications
              </button>
            )}
            {isAuthenticated && (
              <button
                className={`nav-link nav-button ${activeView === 'profile' ? 'active' : ''}`}
                type="button"
                onClick={() => {
                  setActiveView('profile')
                  setMobileMenuOpen(false)
                  setSelectedEvent(null)
                }}
              >
                {t('myProfile')}
              </button>
            )}
            {canViewPaymentReports && (
              <button
                className={`nav-link nav-button ${activeView === 'payment-reports' ? 'active' : ''}`}
                type="button"
                onClick={() => {
                  setActiveView('payment-reports')
                  setMobileMenuOpen(false)
                  setSelectedEvent(null)
                }}
              >
                {t('paymentReports')}
              </button>
            )}
            {canReviewPayments && (
              <button
                className={`nav-link nav-button ${activeView === 'payments' ? 'active' : ''}`}
                type="button"
                onClick={() => {
                  setActiveView('payments')
                  setMobileMenuOpen(false)
                  setSelectedEvent(null)
                }}
              >
                {t('paymentReviews')}
              </button>
            )}
            <label className="language-selector">
              <span>{t('language')}</span>
              <select
                value={language}
                onChange={(event) =>
                  void setLanguage(event.target.value as 'EN' | 'AM' | 'TI')
                }
                aria-label="Select language"
              >
                <option value="EN">EN</option>
                <option value="AM">አማ</option>
                <option value="TI">ትግ</option>
              </select>
            </label>
            <button
              className="nav-link nav-button mobile-auth-button"
              type="button"
              onClick={() => {
                setMobileMenuOpen(false)

                if (isAuthenticated) {
                  void logout()
                } else {
                  setAuthMode('login')
                  setAuthOpen(true)
                }
              }}
            >
              {isAuthenticated ? t('logout') : t('login')}
            </button>
          </nav>

          <div className="header-actions">
            {isAuthenticated ? (
              <>
                <span className="signed-in-label">
                  Hello, {user?.firstName}
                </span>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => void logout()}
                >
                  {t('logout')}
                </button>
              </>
            ) : (
              <button
                className="text-button"
                type="button"
                onClick={() => {
                  setAuthMode('login')
                  setAuthOpen(true)
                }}
              >
                {t('login')}
              </button>
            )}

            {canCreateEvent && (
              <button
                className="header-cta"
                type="button"
                onClick={() => {
                  setActiveView('my-events')
                  setMobileMenuOpen(false)
                  setSelectedEvent(null)
                }}
              >
                Create an event <ArrowRight size={16} />
              </button>
            )}
          </div>

          <button
            className="mobile-menu-button"
            type="button"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            {mobileMenuOpen ? <X /> : <Menu />}
          </button>
        </div>
      </header>

      <main>
        {activeView === 'organizer-registration' ? (
          <OrganizerRegistrationPanel
            accessToken={accessToken}
            refreshUser={refreshUser}
          />
        ) : activeView === 'organizer-applications' ? (
          <OrganizerApplicationsPanel accessToken={accessToken} />
        ) : activeView === 'scanner' ? (
          <CheckInScannerPanel accessToken={accessToken} />
        ) : activeView === 'pending-events' ? (
          <PendingEventsPanel accessToken={accessToken} />
        ) : activeView === 'my-events' ? (
          <MyEventsPanel
            accessToken={accessToken}
            memberships={user?.organizerMemberships ?? []}
          />
        ) : activeView === 'bank-accounts' ? (
          <OrganizerBankAccountsPanel
            accessToken={accessToken}
            memberships={user?.organizerMemberships ?? []}
          />
        ) : activeView === 'team' ? (
          <OrganizerTeamPanel
            accessToken={accessToken}
            memberships={user?.organizerMemberships ?? []}
          />
        ) : activeView === 'organizer-dashboard' ? (
          <OrganizerDashboard
            accessToken={accessToken}
            memberships={user?.organizerMemberships ?? []}
          />
        ) : activeView === 'profile' ? (
          <ProfilePanel />
        ) : activeView === 'orders' ? (
          <MyOrdersPanel
            accessToken={accessToken}
            onViewTickets={() => setActiveView('tickets')}
          />
        ) : activeView === 'tickets' ? (
          <MyTicketsPanel accessToken={accessToken} />
        ) : activeView === 'payments' ? (
          <PaymentReviewPanel accessToken={accessToken} />
        ) : activeView === 'payment-reports' ? (
          <PaymentReportsPanel accessToken={accessToken} />
        ) : (
          <>
        <section className="hero-section">
          <div className="hero-orb hero-orb-one" />
          <div className="hero-orb hero-orb-two" />

          <div className="hero-content">
            <div className="eyebrow hero-eyebrow">
              <Sparkles size={14} />
              <span>{t('heroEyebrow')}</span>
            </div>

            <h1>
              {t('heroTitleFirst')}
              <br />
              <span>{t('heroTitleSecond')}</span> experience.
            </h1>

            <p className="hero-description">
              {t('heroDescription')}
            </p>

            <form className="search-panel" onSubmit={handleSearch}>
              <div className="search-input-wrap">
                <Search size={20} />
                <input
                  aria-label={t('searchEvents')}
                  placeholder={t('searchPlaceholder')}
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                />
              </div>

              <button className="search-button" type="submit">
                {t('searchEvents')} <ArrowRight size={17} />
              </button>
            </form>

            <div className="hero-trust">
              <span>
                <ShieldCheck size={16} /> {t('verifiedOrganizers')}
              </span>
              <span className="trust-divider" />
              <span>
                <Ticket size={16} /> {t('digitalTickets')}
              </span>
            </div>
          </div>

          <div className="hero-side-note">
            <span className="side-note-line" />
            <span>{t('experiencesTogether')}</span>
          </div>

          <div className="hero-bottom-label">ELROI EVENTS Â· ETHIOPIA</div>
        </section>

        <section className="category-section" id="categories">
          <div className="section-heading category-heading">
            <div>
              <span className="eyebrow">{t('exploreInterests')}</span>
              <h2>{t('findEventType')}</h2>
            </div>
            <span className="category-hint">
              {t('chooseCategory')}
            </span>
          </div>

          <div className="category-list">
            <button
              className={`category-chip ${
                activeCategory === 'All events' ? 'selected' : ''
              }`}
              type="button"
              onClick={() => {
                setActiveCategory('All events')
                setPage(1)
              }}
            >
              <span className="category-icon" aria-hidden="true">
                {getCategoryIcon('all')}
              </span>
              {t('allEvents')}
            </button>

            {categories.map((category) => (
              <button
                className={`category-chip ${
                  activeCategory === category.name ? 'selected' : ''
                }`}
                key={category.id}
                type="button"
                onClick={() => {
                  setActiveCategory(category.name)
                  setPage(1)
                }}
              >
                <span className="category-icon" aria-hidden="true">
                  {getCategoryIcon(category.name, category.slug)}
                </span>
                {category.name}
              </button>
            ))}
          </div>
        </section>

        <section className="events-section" id="discover">
          <div className="section-heading events-heading">
            <div>
              <span className="eyebrow">{t('curatedForYou')}</span>
              <h2>
                {searchTerm
                  ? `${t('resultsFor')} "${searchTerm}"`
                  : t('discoverUpcoming')}
              </h2>
              <p className="section-subtitle">
                {t('findNearYou')}
              </p>
            </div>

            <button
              className="view-all-button"
              type="button"
              onClick={clearFilters}
            >
              {t('viewAllEvents')} <ArrowRight size={16} />
            </button>
          </div>

          <div className="marketplace-filters">
            <div className="marketplace-filter-field">
              <label htmlFor="marketplace-city">{t('city')}</label>
              <input
                id="marketplace-city"
                type="text"
                placeholder={t('cityPlaceholder')}
                value={cityFilter}
                onChange={(event) => {
                  setCityFilter(event.target.value)
                  setPage(1)
                }}
              />
            </div>

            <div className="marketplace-filter-field">
              <label htmlFor="marketplace-from">{t('fromDate')}</label>
              <input
                id="marketplace-from"
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(event) => {
                  setFromDate(event.target.value)
                  setPage(1)
                }}
              />
            </div>

            <div className="marketplace-filter-field">
              <label htmlFor="marketplace-to">{t('toDate')}</label>
              <input
                id="marketplace-to"
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(event) => {
                  setToDate(event.target.value)
                  setPage(1)
                }}
              />
            </div>

            <div className="marketplace-filter-field">
              <label htmlFor="marketplace-sort">{t('sortBy')}</label>
              <select
                id="marketplace-sort"
                value={sortOrder}
                onChange={(event) => {
                  setSortOrder(event.target.value as 'upcoming' | 'newest')
                  setPage(1)
                }}
              >
                <option value="upcoming">{t('upcomingFirst')}</option>
                <option value="newest">{t('recentlyAdded')}</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="loading-grid" aria-label={t('loadingEvents')}>
              {[1, 2, 3].map((item) => (
                <div className="skeleton-card" key={item} />
              ))}
            </div>
          ) : error ? (
            <div className="state-panel">
              <div className="state-icon">
                <Ticket size={25} />
              </div>
              <h3>{t('eventsTakingBreak')}</h3>
              <p>{error}</p>
              <button
                className="search-button retry-button"
                onClick={() => setRefreshKey((key) => key + 1)}
                type="button"
              >
                {t('tryAgain')} <ArrowRight size={16} />
              </button>
            </div>
          ) : visibleEvents.length === 0 ? (
            <div className="state-panel">
              <div className="state-icon">
                <Search size={25} />
              </div>
              <h3>{t('noEventsFound')}</h3>
              <p>{t('tryAnotherSearch')}</p>
              <button
                className="search-button retry-button"
                type="button"
                onClick={clearFilters}
              >
                {t('clearFilters')} <X size={16} />
              </button>
            </div>
          ) : (
            <div className="event-grid">
              {visibleEvents.map((event, index: number) => (
                <article className="event-card" key={event.id}>
                  <button
                    className={`event-art ${getCategoryClass(
                      event.category?.name,
                    )} art-${index % 4}`}
                    type="button"
                    onClick={() => void openEvent(event)}
                    aria-label={`${t('viewEvent')} ${event.title}`}
                  >
                    <span className="art-topline">
                      <span className="art-brand">ELROI EVENTS</span>
                      <span className="art-symbol" aria-hidden="true">
                        {getCategoryIcon(
                          event.category?.name,
                          event.category?.slug,
                        )}
                      </span>
                    </span>

                    <span className="art-title">
                      {event.category?.name || t('specialEvent')}
                    </span>

                    <span className="art-decoration" />

                    <span className="art-bottomline">
                      <span>{formatDate(event.startsAt)}</span>
                      <span>DISCOVER MORE â†—</span>
                    </span>
                  </button>

                  <div className="event-card-body">
                    <div className="event-card-meta">
                      <span className="event-category-label">
                        {event.category?.name || t('event')}
                      </span>
                      <span className="event-date-short">
                        {formatDate(event.startsAt)}
                      </span>
                    </div>

                    <h3>{event.title}</h3>

                    <div className="event-location">
                      <MapPin size={15} />
                      <span>
                        {event.venue?.city ||
                          event.venue?.name ||
                          t('locationTBA')}
                      </span>
                    </div>

                    <div className="event-card-footer">
                      <span className="organizer-name">
                        {event.organizer?.name || 'Elroi Events'}
                      </span>

                      <button
                        className="event-link"
                        type="button"
                        onClick={() => void openEvent(event)}
                      >
                        {t('viewEvent')} <ArrowRight size={15} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {!loading && !error && pagination.total > 0 && (
            <div className="marketplace-pagination">
              <span className="marketplace-results-meta">
                {pagination.total} event{pagination.total === 1 ? '' : 's'} found
                {' Â· '}
                Page {pagination.page} of {pagination.totalPages}
              </span>

              <div className="marketplace-pagination-actions">
                <button
                  type="button"
                  disabled={!pagination.hasPreviousPage}
                  onClick={() => {
                    setPage((current) => Math.max(1, current - 1))
                  }}
                >
                  Previous
                </button>

                <button
                  type="button"
                  disabled={!pagination.hasNextPage}
                  onClick={() => {
                    setPage((current) => current + 1)
                  }}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="about-section" id="about">
          <div className="about-intro">
            <span className="about-eyebrow">
              <Sparkles size={16} />
              {t('elroiExperience')}
            </span>

            <h2>{t('goodEvents')}</h2>

            <p>{t('discoverBookTickets')}</p>
          </div>

          <div className="about-benefits">
            <div className="about-benefit">
              <ShieldCheck size={25} />
              <span>{t('verifiedEvents')}</span>
            </div>

            <div className="about-benefit">
              <Ticket size={25} />
              <span>{t('digitalTickets')}</span>
            </div>

            <div className="about-benefit">
              <Sparkles size={25} />
              <span>{t('easyDiscovery')}</span>
            </div>
          </div>

          <div className="about-contact">
            <div className="about-contact-heading">
              <span className="about-contact-icon">
                <Phone size={22} />
              </span>
              <div>
                <h3>{t('contactUs')}</h3>
                <p>We are here to help you!</p>
              </div>
            </div>

            <div className="about-phone-list">
              <a href="tel:0908411380" className="about-phone main">
                <Phone size={22} />
                <span>
                  <small>{t('mainPhone')}</small>
                  <strong>0908411380</strong>
                </span>
              </a>

              <a href="tel:0983180718" className="about-phone">
                <Phone size={19} />
                <strong>0983180718</strong>
              </a>

              <a href="tel:0940833776" className="about-phone">
                <Phone size={19} />
                <strong>0940833776</strong>
              </a>

              <a href="tel:0914009391" className="about-phone">
                <Phone size={19} />
                <strong>0914009391</strong>
              </a>
            </div>
          </div>
        </section>
          </>
        )}
      </main>

      <footer className="site-footer">
        <a className="brand footer-brand" href="#" aria-label="Elroi Events home">
          <img
            src="/elroi-logo.png"
            alt="Elroi Events logo"
            className="site-logo footer-logo"
          />
          </a>
        <p>{t('footerTagline')}</p>
        <span className="footer-copy">
          Ã¯Â¿Â½ {new Date().getFullYear()} Elroi Events
        </span>
      </footer>

      <AuthModal
        open={authOpen}
        initialMode={authMode}
        onClose={() => setAuthOpen(false)}
      />

      {selectedEvent && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeEvent()
          }}
        >
          <section
            className="event-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="event-modal-title"
          >
            <button
              className="modal-close"
              type="button"
              onClick={closeEvent}
              aria-label={t('closeEvent')}
            >
              <X size={21} />
            </button>

            <div
              className={`modal-art ${getCategoryClass(
                selectedEvent.category?.name,
              )}`}
            >
              <span className="art-brand">ELROI EVENTS</span>
              <span className="modal-art-category">
                {selectedEvent.category?.name || 'EVENT'}
              </span>
              <Ticket size={48} strokeWidth={1.2} />
            </div>

            <div className="modal-content">
              {detailLoading ? (
                <div className="modal-loading">
                  {t('loadingDetails')}
                </div>
              ) : detailError ? (
                <div className="modal-error">{detailError}</div>
              ) : (
                <>
                  <span className="eyebrow">
                    {selectedEvent.category?.name || t('upcomingEvent')}
                  </span>

                  <h2 id="event-modal-title">{selectedEvent.title}</h2>

                  <div className="modal-info-row">
                    <span>
                      <CalendarDays size={17} />
                      {formatDate(selectedEvent.startsAt)}
                    </span>
                    <span>
                      <Clock3 size={17} />
                      {formatTime(selectedEvent.startsAt)}
                    </span>
                  </div>

                  <div className="modal-info-row">
                    <span>
                      <MapPin size={17} />
                      {selectedEvent.venue?.city ||
                        selectedEvent.venue?.name ||
                        t('locationTBA')}
                    </span>
                  </div>

                  {selectedEvent.description && (
                    <p className="modal-description">
                      {selectedEvent.description}
                    </p>
                  )}

                  <PurchasePanel
                    eventId={selectedEvent.id}
                    ticketTypes={selectedEvent.ticketTypes}
                    accessToken={accessToken}
                    isAuthenticated={isAuthenticated}
                    onLoginRequest={() => {
                      setAuthMode('login')
                      setAuthOpen(true)
                    }}
                  />
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

export default App
