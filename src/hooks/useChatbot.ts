import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type {
  Message,
  CaseData,
  Exception,
  HandoffSummary,
  ConversationState,
  ExceptionType,
  IncidentType,
} from '../types/chatbot';

const WELCOME_MESSAGE =
  'Hola, soy el asistente de IKEA. Cuéntame tu devolución o incidencia y revisaré si puedo ayudarte o si debo derivarla.';

export function useChatbot() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversationState, setConversationState] = useState<ConversationState>('welcome');
  const [caseData, setCaseData] = useState<CaseData>({
    order_number: null,
    product: null,
    incident_type: null,
    days_since_purchase: null,
    product_state: 'nuevo',
    has_promotion: false,
    partial_return: false,
    visible_damage: false,
    missing_packages: 0,
    delivered_without_signature: false,
  });
  const [exceptions, setExceptions] = useState<Exception[]>([]);
  const [fallbackCount, setFallbackCount] = useState(0);
  const [caseId, setCaseId] = useState<string | null>(null);

  const createConversation = useCallback(async () => {
    const { data, error } = await supabase
      .from('conversations')
      .insert({ status: 'active' })
      .select()
      .maybeSingle();

    if (error) {
      console.error('Error creating conversation:', error);
      return null;
    }

    return data?.id || null;
  }, []);

  const saveMessage = useCallback(
    async (role: 'user' | 'bot', content: string) => {
      if (!conversationId) return;

      const { data } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          role,
          content,
        })
        .select()
        .maybeSingle();

      if (data) {
        setMessages((prev) => [...prev, data]);
      }
    },
    [conversationId]
  );

  const addBotMessage = useCallback(
    async (content: string) => {
      setIsTyping(true);
      await new Promise((resolve) => setTimeout(resolve, 800));
      await saveMessage('bot', content);
      setIsTyping(false);
    },
    [saveMessage]
  );

  const detectExceptions = useCallback(
    (data: CaseData): ExceptionType[] => {
      const detected: ExceptionType[] = [];

      if (data.days_since_purchase !== null && data.days_since_purchase > 30) {
        detected.push('Fuera_de_plazo');
      }

      if (data.product_state === 'montado') {
        detected.push('Producto_montado');
      }

      if (data.partial_return && data.has_promotion) {
        detected.push('Promocion_conjunta');
      }

      if (data.visible_damage || data.missing_packages > 0) {
        detected.push('Incidencia_transporte_grave');
      }

      if (data.delivered_without_signature) {
        detected.push('Sin_prueba_entrega');
      }

      return detected;
    },
    []
  );

  const createCase = useCallback(
    async (data: CaseData) => {
      if (!conversationId) return null;

      const { data: caseRecord, error } = await supabase
        .from('cases')
        .insert({
          conversation_id: conversationId,
          order_number: data.order_number,
          product: data.product,
          incident_type: data.incident_type,
          days_since_purchase: data.days_since_purchase,
          product_state: data.product_state,
          additional_info: {
            has_promotion: data.has_promotion,
            partial_return: data.partial_return,
            visible_damage: data.visible_damage,
            missing_packages: data.missing_packages,
            delivered_without_signature: data.delivered_without_signature,
          },
        })
        .select()
        .maybeSingle();

      if (error) {
        console.error('Error creating case:', error);
        return null;
      }

      return caseRecord?.id || null;
    },
    [conversationId]
  );

  const saveExceptions = useCallback(
    async (caseId: string, exceptionTypes: ExceptionType[]) => {
      for (const type of exceptionTypes) {
        await supabase.from('exceptions').insert({
          case_id: caseId,
          exception_type: type,
          details: {},
        });
      }
    },
    []
  );

  const generateHandoffSummary = useCallback(
    (detectedExceptions: ExceptionType[]): HandoffSummary => {
      return {
        intent: 'Devolucion_o_Incidencia',
        order_number: caseData.order_number,
        product: caseData.product,
        days_since_purchase: caseData.days_since_purchase,
        product_state: caseData.product_state,
        incident_type: caseData.incident_type,
        exceptions: detectedExceptions,
        user_tone: 'neutral',
        conversation_history: messages,
      };
    },
    [caseData, messages]
  );

  const escalateToHuman = useCallback(
    async (detectedExceptions: ExceptionType[]) => {
      const summary = generateHandoffSummary(detectedExceptions);

      if (conversationId) {
        await supabase
          .from('conversations')
          .update({
            status: 'escalated',
            handoff_summary: summary,
          })
          .eq('id', conversationId);
      }

      setConversationState('escalated');
      await addBotMessage(
        'Te voy a pasar con un especialista de IKEA. Le enviaré el resumen de tu caso para que no tengas que repetir nada.'
      );
    },
    [conversationId, generateHandoffSummary, addBotMessage]
  );

  const analyzeCase = useCallback(async () => {
    setConversationState('analyzing');

    await addBotMessage(
      `Perfecto, voy a revisar tu caso:\n\n• Pedido: ${caseData.order_number}\n• Producto: ${caseData.product}\n• Incidencia: ${caseData.incident_type}\n\nDéjame analizar la situación...`
    );

    const detectedExceptions = detectExceptions(caseData);

    if (detectedExceptions.length > 0) {
      const newCaseId = await createCase(caseData);
      if (newCaseId) {
        setCaseId(newCaseId);
        await saveExceptions(newCaseId, detectedExceptions);
      }

      setExceptions(
        detectedExceptions.map((type) => ({ type, details: {} }))
      );

      if (detectedExceptions.includes('Fuera_de_plazo')) {
        await addBotMessage(
          'Veo que han pasado más de 30 días desde tu compra. Este caso necesita una revisión manual. No puedo prometerte un reembolso automático.'
        );
      }

      if (detectedExceptions.includes('Producto_montado')) {
        await addBotMessage(
          'Entiendo que el producto ya está montado. Esto requiere una validación adicional por parte de nuestro equipo.'
        );
      }

      if (detectedExceptions.includes('Promocion_conjunta')) {
        await addBotMessage(
          'Como la compra incluía una promoción conjunta, necesito que un especialista revise el caso. No puedo recalcular el importe automáticamente.'
        );
      }

      if (detectedExceptions.includes('Incidencia_transporte_grave')) {
        await addBotMessage(
          'Lamento los daños ocurridos durante el transporte. ¿Podrías proporcionarme más detalles o fotos del daño?'
        );
      }

      if (detectedExceptions.includes('Sin_prueba_entrega')) {
        await addBotMessage(
          'Veo que el pedido figura como entregado pero sin firma. Voy a iniciar una investigación logística.'
        );
      }

      await escalateToHuman(detectedExceptions);
    } else {
      const newCaseId = await createCase(caseData);
      if (newCaseId) {
        setCaseId(newCaseId);
      }

      setConversationState('resolved');
      await addBotMessage(
        'He registrado tu solicitud correctamente. Nuestro equipo la revisará y te contactaremos pronto con la resolución.'
      );

      if (conversationId) {
        await supabase
          .from('conversations')
          .update({ status: 'closed' })
          .eq('id', conversationId);
      }
    }
  }, [
    caseData,
    detectExceptions,
    createCase,
    saveExceptions,
    escalateToHuman,
    addBotMessage,
    conversationId,
  ]);

  const extractOrderNumber = (text: string): string | null => {
    const patterns = [
      /\b\d{3}-\d{4}-\d{3}\b/,
      /\b\d{10,12}\b/,
      /pedido\s*[:#]?\s*(\d{3}-\d{4}-\d{3}|\d{10,12})/i,
    ];

    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) {
        return match[0].replace(/pedido\s*[:#]?\s*/i, '');
      }
    }

    return null;
  };

  const extractIncidentType = (text: string): IncidentType => {
    const lowerText = text.toLowerCase();

    if (
      lowerText.includes('plazo') ||
      lowerText.includes('devolv') ||
      lowerText.includes('30 días') ||
      lowerText.includes('devolver')
    ) {
      return 'plazo';
    }

    if (
      lowerText.includes('montaje') ||
      lowerText.includes('montar') ||
      lowerText.includes('montado') ||
      lowerText.includes('piezas') ||
      lowerText.includes('tornillos')
    ) {
      return 'montaje';
    }

    if (
      lowerText.includes('transporte') ||
      lowerText.includes('entrega') ||
      lowerText.includes('daño') ||
      lowerText.includes('roto') ||
      lowerText.includes('golpe')
    ) {
      return 'transporte';
    }

    return null;
  };

  const extractDaysSincePurchase = (text: string): number | null => {
    const patterns = [
      /hace\s+(\d+)\s+d[ií]as?/i,
      /(\d+)\s+d[ií]as?\s+atrás/i,
      /comprado\s+hace\s+(\d+)/i,
      /(\d+)\s+d[ií]as?\s+desde/i,
    ];

    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match && match[1]) {
        return parseInt(match[1], 10);
      }
    }

    return null;
  };

  const handleUserMessage = useCallback(
    async (content: string) => {
      if (!conversationId) return;

      await saveMessage('user', content);

      const lowerContent = content.toLowerCase();

      if (conversationState === 'welcome') {
        const orderNumber = extractOrderNumber(content);
        const incidentType = extractIncidentType(content);
        const days = extractDaysSincePurchase(content);

        if (orderNumber) {
          setCaseData((prev) => ({ ...prev, order_number: orderNumber }));
        }

        if (incidentType) {
          setCaseData((prev) => ({ ...prev, incident_type: incidentType }));
        }

        if (days !== null) {
          setCaseData((prev) => ({ ...prev, days_since_purchase: days }));
        }

        setConversationState('collecting_order_number');

        if (!orderNumber) {
          await addBotMessage(
            'Entiendo. Para ayudarte, necesito el número de tu pedido. ¿Puedes proporcionármelo?'
          );
        } else {
          setConversationState('collecting_product');
          await addBotMessage(
            'Perfecto. ¿Qué producto está afectado por la devolución o incidencia?'
          );
        }
      } else if (conversationState === 'collecting_order_number') {
        const orderNumber = extractOrderNumber(content);

        if (orderNumber) {
          setCaseData((prev) => ({ ...prev, order_number: orderNumber }));
          setConversationState('collecting_product');
          setFallbackCount(0);
          await addBotMessage(
            '¿Qué producto está afectado por la devolución o incidencia?'
          );
        } else {
          const newFallbackCount = fallbackCount + 1;
          setFallbackCount(newFallbackCount);

          if (newFallbackCount >= 2) {
            await addBotMessage(
              'Si lo prefieres, puedo ponerte en contacto con un especialista que revise tu caso.'
            );
            await escalateToHuman([]);
          } else {
            await addBotMessage(
              'No he podido identificar el número de pedido. Por favor, indícame el número de pedido (por ejemplo: 450-2891-334).'
            );
          }
        }
      } else if (conversationState === 'collecting_product') {
        if (content.trim().length > 2) {
          setCaseData((prev) => ({ ...prev, product: content.trim() }));
          setConversationState('collecting_incident_type');
          setFallbackCount(0);

          const incidentType = extractIncidentType(content);
          if (incidentType) {
            setCaseData((prev) => ({ ...prev, incident_type: incidentType }));
            setConversationState('collecting_additional_info');
            await addBotMessage(
              '¿Hace cuántos días realizaste la compra? Y si es posible, ¿el producto está sin usar, montado o ya en uso?'
            );
          } else {
            await addBotMessage(
              'Entendido. ¿Cuál es el tipo de incidencia? Por ejemplo: problema con el plazo de devolución, problema de montaje, o daño durante el transporte.'
            );
          }
        } else {
          const newFallbackCount = fallbackCount + 1;
          setFallbackCount(newFallbackCount);

          if (newFallbackCount >= 2) {
            await addBotMessage(
              'Si lo prefieres, puedo ponerte en contacto con un especialista que revise tu caso.'
            );
            await escalateToHuman([]);
          } else {
            await addBotMessage(
              'Por favor, indícame qué producto está afectado (por ejemplo: lámpara HEKTAR, mesa LACK, etc.).'
            );
          }
        }
      } else if (conversationState === 'collecting_incident_type') {
        const incidentType = extractIncidentType(content);

        if (incidentType) {
          setCaseData((prev) => ({ ...prev, incident_type: incidentType }));
          setConversationState('collecting_additional_info');
          setFallbackCount(0);
          await addBotMessage(
            '¿Hace cuántos días realizaste la compra? Y si es posible, ¿el producto está sin usar, montado o ya en uso?'
          );
        } else {
          const newFallbackCount = fallbackCount + 1;
          setFallbackCount(newFallbackCount);

          if (newFallbackCount >= 2) {
            await addBotMessage(
              'Si lo prefieres, puedo ponerte en contacto con un especialista que revise tu caso.'
            );
            await escalateToHuman([]);
          } else {
            await addBotMessage(
              'No he identificado el tipo de incidencia. ¿Es un problema de plazo de devolución, de montaje, o de transporte?'
            );
          }
        }
      } else if (conversationState === 'collecting_additional_info') {
        const days = extractDaysSincePurchase(content);

        if (days !== null) {
          setCaseData((prev) => ({ ...prev, days_since_purchase: days }));
        }

        if (lowerContent.includes('montado')) {
          setCaseData((prev) => ({ ...prev, product_state: 'montado' }));
        } else if (lowerContent.includes('usado') || lowerContent.includes('uso')) {
          setCaseData((prev) => ({ ...prev, product_state: 'usado' }));
        }

        if (
          lowerContent.includes('daño') ||
          lowerContent.includes('roto') ||
          lowerContent.includes('golpe')
        ) {
          setCaseData((prev) => ({ ...prev, visible_damage: true }));
        }

        if (lowerContent.includes('falta') || lowerContent.includes('faltan')) {
          setCaseData((prev) => ({ ...prev, missing_packages: 1 }));
        }

        if (
          lowerContent.includes('promoción') ||
          lowerContent.includes('promo') ||
          lowerContent.includes('oferta')
        ) {
          setCaseData((prev) => ({ ...prev, has_promotion: true }));
        }

        if (lowerContent.includes('parcial') || lowerContent.includes('solo')) {
          setCaseData((prev) => ({ ...prev, partial_return: true }));
        }

        if (
          lowerContent.includes('sin firma') ||
          lowerContent.includes('no firmé') ||
          lowerContent.includes('no lo recibí')
        ) {
          setCaseData((prev) => ({
            ...prev,
            delivered_without_signature: true,
          }));
        }

        await analyzeCase();
      }
    },
    [
      conversationId,
      conversationState,
      fallbackCount,
      saveMessage,
      addBotMessage,
      escalateToHuman,
      analyzeCase,
    ]
  );

  useEffect(() => {
    const initConversation = async () => {
      const id = await createConversation();
      if (id) {
        setConversationId(id);
        await saveMessage('bot', WELCOME_MESSAGE);
      }
    };

    initConversation();
  }, []);

  return {
    messages,
    isTyping,
    conversationState,
    sendMessage: handleUserMessage,
    exceptions,
  };
}
