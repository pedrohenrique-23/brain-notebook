import React, { useMemo, useState } from 'react';
import { Task, TaskCategory } from '../../types';
import {
  Plus,
  Edit2,
  Trash2,
  CheckSquare,
  Check,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { getTodayDateString } from '../../services/storage';
import { cycleTaskStatus, deleteTask, toggleTaskComplete } from '../../services/tasks';

interface TasksPageProps {
  tasks: Task[];
  onOpenNewTask: (defaultDate?: string) => void;
  onEditTask: (task: Task) => void;
  onDataRefresh: () => void | Promise<void>;
}

type DateFilter = 'all' | 'today' | 'tomorrow' | 'week' | 'overdue' | 'completed';
type TaskViewMode = 'checklist' | 'bujo' | 'calendar';
type CalendarStatusFilter = 'all' | 'pending' | 'completed';

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function formatDateKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatReadableDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dateObj = new Date(y, m - 1, d);
  const formatted = dateObj.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export const TasksPage: React.FC<TasksPageProps> = ({
  tasks,
  onOpenNewTask,
  onEditTask,
  onDataRefresh,
}) => {
  const [viewMode, setViewMode] = useState<TaskViewMode>('checklist');
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [calStatusFilter, setCalStatusFilter] = useState<CalendarStatusFilter>('all');

  const todayStr = getTodayDateString();
  const now = new Date();
  const [calYear, setCalYear] = useState<number>(now.getFullYear());
  const [calMonth, setCalMonth] = useState<number>(now.getMonth());
  const [selectedCalDate, setSelectedCalDate] = useState<string>(todayStr);

  const handleStatusToggle = async (task: Task) => {
    try {
      await cycleTaskStatus(task);
      await onDataRefresh();
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : 'Erro ao atualizar tarefa.');
    }
  };

  const handleToggleChecklist = async (task: Task) => {
    try {
      await toggleTaskComplete(task);
      await onDataRefresh();
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : 'Erro ao atualizar tarefa.');
    }
  };

  const handleDelete = async (taskId: string) => {
    if (!window.confirm('Deseja excluir esta tarefa do caderno?')) return;
    try {
      await deleteTask(taskId);
      await onDataRefresh();
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : 'Erro ao excluir tarefa.');
    }
  };

  // Filtragem para modos Checklist / BuJo
  const filteredTasks = tasks.filter((t) => {
    if (categoryFilter !== 'all' && t.category !== categoryFilter) {
      return false;
    }

    if (dateFilter === 'completed') {
      return t.status === 'completed';
    }

    if (t.status === 'completed' && dateFilter !== 'all') {
      return false;
    }

    if (dateFilter === 'today') {
      return t.due_date === todayStr;
    }

    if (dateFilter === 'tomorrow') {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStr = formatDateKey(
        tomorrow.getFullYear(),
        tomorrow.getMonth(),
        tomorrow.getDate()
      );
      return t.due_date === tomorrowStr;
    }

    if (dateFilter === 'overdue') {
      return t.due_date && t.due_date < todayStr && t.status !== 'completed';
    }

    if (dateFilter === 'week') {
      if (!t.due_date) return false;
      const today = new Date();
      const in7Days = new Date();
      in7Days.setDate(today.getDate() + 7);
      const in7DaysStr = formatDateKey(
        in7Days.getFullYear(),
        in7Days.getMonth(),
        in7Days.getDate()
      );
      return t.due_date >= todayStr && t.due_date <= in7DaysStr;
    }

    return true;
  });

  // Filtragem para o modo Calendário
  const calendarFilteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (categoryFilter !== 'all' && t.category !== categoryFilter) {
        return false;
      }
      if (calStatusFilter === 'pending' && t.status === 'completed') {
        return false;
      }
      if (calStatusFilter === 'completed' && t.status !== 'completed') {
        return false;
      }
      return true;
    });
  }, [tasks, categoryFilter, calStatusFilter]);

  // Agrupamento de tarefas por data (YYYY-MM-DD)
  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    calendarFilteredTasks.forEach((t) => {
      if (!t.due_date) return;
      const list = map.get(t.due_date) || [];
      list.push(t);
      map.set(t.due_date, list);
    });
    return map;
  }, [calendarFilteredTasks]);

  const unscheduledTasks = useMemo(() => {
    return calendarFilteredTasks.filter((t) => !t.due_date);
  }, [calendarFilteredTasks]);

  // Células do calendário mensal
  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const prevMonthYear = calMonth === 0 ? calYear - 1 : calYear;
    const prevMonthIdx = calMonth === 0 ? 11 : calMonth - 1;
    const daysInPrevMonth = new Date(prevMonthYear, prevMonthIdx + 1, 0).getDate();

    const nextMonthYear = calMonth === 11 ? calYear + 1 : calYear;
    const nextMonthIdx = calMonth === 11 ? 0 : calMonth + 1;

    const cells: {
      day: number;
      dateStr: string;
      isCurrentMonth: boolean;
      isToday: boolean;
    }[] = [];

    // Dias do mês anterior
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const day = daysInPrevMonth - i;
      const dateStr = formatDateKey(prevMonthYear, prevMonthIdx, day);
      cells.push({
        day,
        dateStr,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
      });
    }

    // Dias do mês atual
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = formatDateKey(calYear, calMonth, day);
      cells.push({
        day,
        dateStr,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
      });
    }

    // Completar última semana com dias do próximo mês
    const remaining = (7 - (cells.length % 7)) % 7;
    for (let day = 1; day <= remaining; day++) {
      const dateStr = formatDateKey(nextMonthYear, nextMonthIdx, day);
      cells.push({
        day,
        dateStr,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
      });
    }

    return cells;
  }, [calYear, calMonth, todayStr]);

  const monthPrefix = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
  const monthTasks = useMemo(() => {
    return calendarFilteredTasks.filter((t) => t.due_date?.startsWith(monthPrefix));
  }, [calendarFilteredTasks, monthPrefix]);
  const monthCompletedCount = monthTasks.filter((t) => t.status === 'completed').length;

  const selectedDayTasks = tasksByDate.get(selectedCalDate) || [];

  const handlePrevCalMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((prev) => prev - 1);
    } else {
      setCalMonth((prev) => prev - 1);
    }
  };

  const handleNextCalMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((prev) => prev + 1);
    } else {
      setCalMonth((prev) => prev + 1);
    }
  };

  const handleJumpToday = () => {
    const d = new Date();
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
    setSelectedCalDate(todayStr);
  };

  const categories: TaskCategory[] = ['Pessoal', 'Trabalho', 'Estudos', 'Saúde', 'Espiritual', 'Geral'];
  const completedCount = filteredTasks.filter((t) => t.status === 'completed').length;
  const progressPct = filteredTasks.length > 0 ? Math.round((completedCount / filteredTasks.length) * 100) : 0;

  return (
    <div className="page-sheet">
      <div className="journal-header">
        <div>
          <div className="journal-date-badge">ORGANIZAÇÃO DIÁRIA</div>
          <h1 className="journal-heading-script">Minhas Tarefas</h1>
        </div>
        <div className="journal-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          {/* Seletor de Modo de Visualização: Checklist vs BuJo vs Calendário */}
          <div className="task-view-mode-tabs">
            <button
              type="button"
              className={`task-view-tab-btn ${viewMode === 'checklist' ? 'active' : ''}`}
              onClick={() => setViewMode('checklist')}
              title="Visualização em Checklist com caixas de marcação direta"
            >
              <CheckSquare size={14} />
              <span>Checklist</span>
            </button>
            <button
              type="button"
              className={`task-view-tab-btn ${viewMode === 'bujo' ? 'active' : ''}`}
              onClick={() => setViewMode('bujo')}
              title="Visualização Bullet Journal (○ Pendente, ◐ Em andamento, ● Concluída)"
            >
              <span style={{ fontSize: '1rem', lineHeight: 1 }}>○</span>
              <span>Lista BuJo</span>
            </button>
            <button
              type="button"
              className={`task-view-tab-btn ${viewMode === 'calendar' ? 'active' : ''}`}
              onClick={() => setViewMode('calendar')}
              title="Visualização em Calendário Mensal"
            >
              <CalendarIcon size={14} />
              <span>Calendário</span>
            </button>
          </div>

          <button
            className="btn-ink-primary"
            onClick={() => onOpenNewTask(viewMode === 'calendar' ? selectedCalDate : undefined)}
          >
            <Plus size={16} /> Nova Tarefa
          </button>
        </div>
      </div>

      {/* FILTROS TEMPORAIS (NOS MODOS LISTA) OU STATUS (NO MODO CALENDÁRIO) */}
      {viewMode !== 'calendar' ? (
        <div className="filter-bar">
          <button
            className={`filter-tab-btn ${dateFilter === 'all' ? 'active' : ''}`}
            onClick={() => setDateFilter('all')}
          >
            Todas ({tasks.length})
          </button>
          <button
            className={`filter-tab-btn ${dateFilter === 'today' ? 'active' : ''}`}
            onClick={() => setDateFilter('today')}
          >
            Hoje
          </button>
          <button
            className={`filter-tab-btn ${dateFilter === 'tomorrow' ? 'active' : ''}`}
            onClick={() => setDateFilter('tomorrow')}
          >
            Amanhã
          </button>
          <button
            className={`filter-tab-btn ${dateFilter === 'week' ? 'active' : ''}`}
            onClick={() => setDateFilter('week')}
          >
            Esta Semana
          </button>
          <button
            className={`filter-tab-btn ${dateFilter === 'overdue' ? 'active' : ''}`}
            onClick={() => setDateFilter('overdue')}
          >
            Atrasadas
          </button>
          <button
            className={`filter-tab-btn ${dateFilter === 'completed' ? 'active' : ''}`}
            onClick={() => setDateFilter('completed')}
          >
            Concluídas ({tasks.filter((t) => t.status === 'completed').length})
          </button>
        </div>
      ) : (
        <div className="filter-bar">
          <button
            className={`filter-tab-btn ${calStatusFilter === 'all' ? 'active' : ''}`}
            onClick={() => setCalStatusFilter('all')}
          >
            Todas ({tasks.length})
          </button>
          <button
            className={`filter-tab-btn ${calStatusFilter === 'pending' ? 'active' : ''}`}
            onClick={() => setCalStatusFilter('pending')}
          >
            Pendentes ({tasks.filter((t) => t.status !== 'completed').length})
          </button>
          <button
            className={`filter-tab-btn ${calStatusFilter === 'completed' ? 'active' : ''}`}
            onClick={() => setCalStatusFilter('completed')}
          >
            Concluídas ({tasks.filter((t) => t.status === 'completed').length})
          </button>
        </div>
      )}

      {/* FILTRO DE CATEGORIAS */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginRight: '0.35rem' }}>
          Categoria:
        </span>
        <button
          className={`filter-tab-btn ${categoryFilter === 'all' ? 'active' : ''}`}
          onClick={() => setCategoryFilter('all')}
          style={{ padding: '0.25rem 0.65rem', fontSize: '0.75rem' }}
        >
          Todas
        </button>
        {categories.map((cat) => (
          <button
            key={cat}
            className={`filter-tab-btn ${categoryFilter === cat ? 'active' : ''}`}
            onClick={() => setCategoryFilter(cat)}
            style={{ padding: '0.25rem 0.65rem', fontSize: '0.75rem' }}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* CONTEÚDO PRINCIPAL: CALENDÁRIO OU LISTAS */}
      {viewMode === 'calendar' ? (
        <div className="task-calendar-wrapper">
          {/* BARRA DO CALENDÁRIO: NAVEGAÇÃO DE MÊS */}
          <div className="task-calendar-toolbar">
            <div className="task-calendar-nav">
              <button
                type="button"
                className="btn-ghost"
                onClick={handlePrevCalMonth}
                title="Mês anterior"
                style={{ padding: '0.35rem' }}
              >
                <ChevronLeft size={18} />
              </button>
              <h2 className="task-calendar-month-title">
                {MONTH_NAMES[calMonth]} {calYear}
              </h2>
              <button
                type="button"
                className="btn-ghost"
                onClick={handleNextCalMonth}
                title="Próximo mês"
                style={{ padding: '0.35rem' }}
              >
                <ChevronRight size={18} />
              </button>
              <button
                type="button"
                className="filter-tab-btn"
                onClick={handleJumpToday}
                style={{ padding: '0.25rem 0.65rem', fontSize: '0.75rem', marginLeft: '0.35rem' }}
              >
                Hoje
              </button>
            </div>

            <div className="task-calendar-stats">
              <span>
                <strong>{monthTasks.length}</strong> {monthTasks.length === 1 ? 'tarefa' : 'tarefas'} neste mês
              </span>
              {monthTasks.length > 0 && (
                <>
                  <span>·</span>
                  <span>
                    <strong>{monthCompletedCount}</strong> concluída{monthCompletedCount === 1 ? '' : 's'}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* GRADE MENSAL DO CALENDÁRIO */}
          <div className="task-calendar-board">
            <div className="task-calendar-weekdays">
              {WEEKDAY_LABELS.map((dayName) => (
                <div key={dayName} className="task-calendar-weekday">
                  {dayName}
                </div>
              ))}
            </div>

            <div className="task-calendar-grid">
              {calendarCells.map((cell) => {
                const dayTasks = tasksByDate.get(cell.dateStr) || [];
                const isSelected = cell.dateStr === selectedCalDate;
                const visibleTasks = dayTasks.slice(0, 3);
                const extraCount = dayTasks.length - visibleTasks.length;

                return (
                  <div
                    key={cell.dateStr}
                    className={`task-calendar-cell ${!cell.isCurrentMonth ? 'is-outside' : ''} ${
                      cell.isToday ? 'is-today' : ''
                    } ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => setSelectedCalDate(cell.dateStr)}
                  >
                    <div className="task-calendar-cell-top">
                      <span className="task-calendar-day-num">{cell.day}</span>
                      <button
                        type="button"
                        className="task-calendar-add-day-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedCalDate(cell.dateStr);
                          onOpenNewTask(cell.dateStr);
                        }}
                        title={`Nova tarefa em ${cell.day}/${calMonth + 1}`}
                        aria-label={`Nova tarefa em ${cell.dateStr}`}
                      >
                        <Plus size={12} />
                      </button>
                    </div>

                    <div className="task-calendar-cell-items">
                      {visibleTasks.map((t) => (
                        <div
                          key={t.id}
                          className={`task-cal-pill ${t.status === 'completed' ? 'is-completed' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCalDate(cell.dateStr);
                            onEditTask(t);
                          }}
                          title={`${t.title} (${t.category})`}
                        >
                          <button
                            type="button"
                            className={`task-cal-pill-status ${t.status}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleToggleChecklist(t);
                            }}
                            title={t.status === 'completed' ? 'Marcar como pendente' : 'Marcar como concluída'}
                            aria-label={`Alternar tarefa ${t.title}`}
                          >
                            {t.status === 'completed' ? '●' : t.status === 'in_progress' ? '◐' : '○'}
                          </button>
                          <span className={`task-priority-dot priority-${t.priority}`} style={{ marginRight: 0, flexShrink: 0 }} />
                          <span className="task-cal-pill-title">{t.title}</span>
                        </div>
                      ))}

                      {extraCount > 0 && (
                        <div className="task-cal-more">+{extraCount} mais</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* PAINEL DO DIA SELECIONADO */}
          <div className="task-calendar-day-panel">
            <div className="task-calendar-day-panel-header">
              <div>
                <div className="journal-date-badge" style={{ marginBottom: '0.2rem' }}>
                  {selectedCalDate === todayStr ? 'HOJE' : 'DIA SELECIONADO'}
                </div>
                <h3 className="task-calendar-day-heading">{formatReadableDate(selectedCalDate)}</h3>
              </div>
              <button
                type="button"
                className="btn-ink-secondary"
                onClick={() => onOpenNewTask(selectedCalDate)}
                style={{ fontSize: '0.82rem', padding: '0.45rem 0.9rem' }}
              >
                <Plus size={14} /> Adicionar neste dia
              </button>
            </div>

            {selectedDayTasks.length === 0 ? (
              <p style={{ fontSize: '0.85rem', color: 'var(--ink-muted)', fontStyle: 'italic', margin: 0 }}>
                Nenhuma tarefa agendada para esta data. Clique em &ldquo;Adicionar neste dia&rdquo; para criar uma.
              </p>
            ) : (
              <div className="task-list">
                {selectedDayTasks.map((t) => (
                  <div key={t.id} className={`task-item ${t.status === 'completed' ? 'completed' : ''}`}>
                    <button
                      type="button"
                      className={`checklist-box-btn ${t.status === 'completed' ? 'checked' : ''}`}
                      onClick={() => handleToggleChecklist(t)}
                      title={t.status === 'completed' ? 'Marcar como pendente' : 'Marcar como concluída'}
                      aria-label={`Marcar tarefa ${t.title}`}
                    >
                      {t.status === 'completed' && <Check size={13} strokeWidth={3} />}
                    </button>

                    <div className="task-content">
                      <div
                        className={`task-title ${t.status === 'completed' ? 'struck' : ''}`}
                        onClick={() => handleToggleChecklist(t)}
                        style={{ cursor: 'pointer' }}
                      >
                        {t.title}
                      </div>
                      {t.description && (
                        <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginTop: '0.2rem', whiteSpace: 'pre-line' }}>
                          {t.description}
                        </p>
                      )}
                      <div className="task-meta">
                        <span className="task-tag">{t.category}</span>
                        <span>·</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                          <span className={`task-priority-dot priority-${t.priority}`} />
                          Prioridade {t.priority === 'high' ? 'Alta' : t.priority === 'medium' ? 'Média' : 'Baixa'}
                        </span>
                        {t.recurrence && t.recurrence !== 'none' && (
                          <>
                            <span>·</span>
                            <span>
                              Recorrência: {t.recurrence === 'daily' ? 'Diária' : t.recurrence === 'weekly' ? 'Semanal' : 'Mensal'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="task-actions">
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => onEditTask(t)}
                        title="Editar tarefa"
                      >
                        <Edit2 size={15} />
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => handleDelete(t.id)}
                        title="Excluir tarefa"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* TAREFAS SEM DATA DEFINIDA */}
          {unscheduledTasks.length > 0 && (
            <div className="task-calendar-day-panel" style={{ marginTop: '1rem' }}>
              <div className="task-calendar-day-panel-header">
                <h3 className="task-calendar-day-heading" style={{ fontSize: '1.05rem' }}>
                  Sem data definida ({unscheduledTasks.length})
                </h3>
              </div>
              <div className="task-list">
                {unscheduledTasks.map((t) => (
                  <div key={t.id} className={`task-item ${t.status === 'completed' ? 'completed' : ''}`}>
                    <button
                      type="button"
                      className={`checklist-box-btn ${t.status === 'completed' ? 'checked' : ''}`}
                      onClick={() => handleToggleChecklist(t)}
                      title={t.status === 'completed' ? 'Marcar como pendente' : 'Marcar como concluída'}
                    >
                      {t.status === 'completed' && <Check size={13} strokeWidth={3} />}
                    </button>
                    <div className="task-content">
                      <div className={`task-title ${t.status === 'completed' ? 'struck' : ''}`}>
                        {t.title}
                      </div>
                      <div className="task-meta">
                        <span className="task-tag">{t.category}</span>
                        <span>·</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                          <span className={`task-priority-dot priority-${t.priority}`} />
                          Prioridade {t.priority === 'high' ? 'Alta' : t.priority === 'medium' ? 'Média' : 'Baixa'}
                        </span>
                      </div>
                    </div>
                    <div className="task-actions">
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => onEditTask(t)}
                        title="Definir data ou editar"
                      >
                        <Edit2 size={15} />
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => handleDelete(t.id)}
                        title="Excluir tarefa"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* BARRA DE PROGRESSO EM MODO CHECKLIST */}
          {viewMode === 'checklist' && filteredTasks.length > 0 && (
            <div className="task-checklist-progress-card">
              <div className="task-checklist-progress-text">
                <span style={{ fontWeight: 600, color: 'var(--ink-primary)', fontSize: '0.82rem' }}>
                  Progresso do Checklist
                </span>
                <span style={{ color: 'var(--ink-secondary)', fontSize: '0.8rem', fontVariantNumeric: 'tabular-nums' }}>
                  <strong>{completedCount}</strong> de {filteredTasks.length} concluídas ({progressPct}%)
                </span>
              </div>
              <div className="task-checklist-progress-track">
                <div
                  className="task-checklist-progress-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {/* LEGENDA BULLET JOURNAL (SOMENTE EM MODO BUJO) */}
          {viewMode === 'bujo' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', padding: '0.65rem 0.9rem', backgroundColor: 'var(--bg-paper-card)', border: '1px solid var(--border-paper)', borderRadius: 'var(--radius-sm)', marginBottom: '1.5rem', fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
              <span style={{ fontWeight: 600 }}>Legenda Bullet Journal:</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                <span style={{ fontSize: '1rem', color: 'var(--ink-secondary)' }}>○</span> Pendente
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                <span style={{ fontSize: '1rem', color: 'var(--accent-terracotta)' }}>◐</span> Em andamento
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                <span style={{ fontSize: '1rem', color: 'var(--accent-sage)' }}>●</span> Concluída
              </span>
            </div>
          )}

          {/* LISTA DE TAREFAS */}
          {filteredTasks.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3.5rem 1rem', color: 'var(--ink-muted)' }}>
              <p style={{ fontFamily: 'var(--font-script)', fontSize: '1.8rem', marginBottom: '0.5rem', color: 'var(--ink-secondary)' }}>
                Nenhuma tarefa encontrada neste filtro
              </p>
              <p style={{ fontSize: '0.85rem' }}>
                Aproveite a tranquilidade ou clique em &ldquo;+ Nova Tarefa&rdquo; para registrar algo.
              </p>
            </div>
          ) : (
            <div className={`task-list ${viewMode === 'checklist' ? 'is-checklist-mode' : ''}`}>
              {filteredTasks.map((t) => (
                <div key={t.id} className={`task-item ${t.status === 'completed' ? 'completed' : ''}`}>
                  {viewMode === 'checklist' ? (
                    <button
                      type="button"
                      className={`checklist-box-btn ${t.status === 'completed' ? 'checked' : ''}`}
                      onClick={() => handleToggleChecklist(t)}
                      title={t.status === 'completed' ? 'Marcar como pendente' : 'Marcar como concluída'}
                      aria-label={`Marcar tarefa ${t.title}`}
                    >
                      {t.status === 'completed' && <Check size={13} strokeWidth={3} />}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={`bujo-bullet-btn ${t.status}`}
                      onClick={() => handleStatusToggle(t)}
                      title="Clique para alternar status (Pendente -> Em andamento -> Concluída)"
                    >
                      {t.status === 'completed' && '●'}
                      {t.status === 'in_progress' && '◐'}
                      {t.status === 'pending' && '○'}
                    </button>
                  )}

                  <div className="task-content">
                    <div
                      className={`task-title ${t.status === 'completed' ? 'struck' : ''}`}
                      onClick={() => (viewMode === 'checklist' ? handleToggleChecklist(t) : undefined)}
                      style={{ cursor: viewMode === 'checklist' ? 'pointer' : 'default' }}
                    >
                      {t.title}
                    </div>
                    {t.description && (
                      <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginTop: '0.2rem', whiteSpace: 'pre-line' }}>
                        {t.description}
                      </p>
                    )}
                    <div className="task-meta">
                      <span className="task-tag">{t.category}</span>
                      <span>·</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                        <span className={`task-priority-dot priority-${t.priority}`} />
                        Prioridade {t.priority === 'high' ? 'Alta' : t.priority === 'medium' ? 'Média' : 'Baixa'}
                      </span>
                      {t.due_date && (
                        <>
                          <span>·</span>
                          <span className="task-date">Prazo: {t.due_date}</span>
                        </>
                      )}
                      {t.recurrence && t.recurrence !== 'none' && (
                        <>
                          <span>·</span>
                          <span>
                            Recorrência: {t.recurrence === 'daily' ? 'Diária' : t.recurrence === 'weekly' ? 'Semanal' : 'Mensal'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="task-actions">
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => onEditTask(t)}
                      title="Editar tarefa"
                    >
                      <Edit2 size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => handleDelete(t.id)}
                      title="Excluir tarefa"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
