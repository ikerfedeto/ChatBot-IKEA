export type MessageRole = 'user' | 'bot';

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  created_at: string;
}

export type ConversationStatus = 'active' | 'closed' | 'escalated';

export type IncidentType = 'plazo' | 'montaje' | 'transporte' | null;

export type ProductState = 'nuevo' | 'montado' | 'usado';

export type ExceptionType =
  | 'Fuera_de_plazo'
  | 'Producto_montado'
  | 'Promocion_conjunta'
  | 'Incidencia_transporte_grave'
  | 'Sin_prueba_entrega'
  | 'Fraude_sospechoso';

export interface CaseData {
  order_number: string | null;
  product: string | null;
  incident_type: IncidentType;
  days_since_purchase: number | null;
  product_state: ProductState;
  has_promotion: boolean;
  partial_return: boolean;
  visible_damage: boolean;
  missing_packages: number;
  delivered_without_signature: boolean;
}

export interface Exception {
  type: ExceptionType;
  details: Record<string, unknown>;
}

export interface HandoffSummary {
  intent: string;
  order_number: string | null;
  product: string | null;
  days_since_purchase: number | null;
  product_state: ProductState;
  incident_type: IncidentType;
  exceptions: ExceptionType[];
  user_tone: 'neutral' | 'frustrated' | 'angry';
  conversation_history: Message[];
}

export type ConversationState =
  | 'welcome'
  | 'collecting_order_number'
  | 'collecting_product'
  | 'collecting_incident_type'
  | 'collecting_additional_info'
  | 'analyzing'
  | 'resolved'
  | 'escalated';
