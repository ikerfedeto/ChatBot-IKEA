/*
  # IKEA Chatbot Schema
  
  1. New Tables
    - `conversations`
      - `id` (uuid, primary key) - Unique conversation identifier
      - `created_at` (timestamptz) - When conversation started
      - `updated_at` (timestamptz) - Last update time
      - `status` (text) - active, closed, escalated
      - `handoff_summary` (jsonb) - Summary data for agent handoff
    
    - `messages`
      - `id` (uuid, primary key) - Unique message identifier
      - `conversation_id` (uuid, foreign key) - Links to conversation
      - `role` (text) - 'user' or 'bot'
      - `content` (text) - Message content
      - `created_at` (timestamptz) - When message was sent
    
    - `cases`
      - `id` (uuid, primary key) - Unique case identifier
      - `conversation_id` (uuid, foreign key) - Links to conversation
      - `order_number` (text) - Customer order number
      - `product` (text) - Affected product
      - `incident_type` (text) - plazo, montaje, transporte
      - `days_since_purchase` (integer) - Days since order
      - `product_state` (text) - nuevo, montado, usado
      - `additional_info` (jsonb) - Extra case details
      - `created_at` (timestamptz) - Case creation time
    
    - `exceptions`
      - `id` (uuid, primary key) - Unique exception identifier
      - `case_id` (uuid, foreign key) - Links to case
      - `exception_type` (text) - Type of exception detected
      - `detected_at` (timestamptz) - When exception was detected
      - `details` (jsonb) - Exception details
  
  2. Security
    - Enable RLS on all tables
    - Allow public insert/select for chatbot functionality (anon access)
*/

-- Create conversations table
CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  status text DEFAULT 'active',
  handoff_summary jsonb DEFAULT '{}'::jsonb,
  fallback_count integer DEFAULT 0
);

-- Create messages table
CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid REFERENCES conversations(id) ON DELETE CASCADE,
  role text NOT NULL,
  content text NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- Create cases table
CREATE TABLE IF NOT EXISTS cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid REFERENCES conversations(id) ON DELETE CASCADE,
  order_number text,
  product text,
  incident_type text,
  days_since_purchase integer,
  product_state text DEFAULT 'nuevo',
  additional_info jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now()
);

-- Create exceptions table
CREATE TABLE IF NOT EXISTS exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid REFERENCES cases(id) ON DELETE CASCADE,
  exception_type text NOT NULL,
  detected_at timestamptz DEFAULT now(),
  details jsonb DEFAULT '{}'::jsonb
);

-- Enable RLS
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE exceptions ENABLE ROW LEVEL SECURITY;

-- Public policies for chatbot (allow anonymous access)
CREATE POLICY "Allow public insert on conversations"
  ON conversations FOR INSERT
  TO anon
  WITH CHECK (true);

CREATE POLICY "Allow public select on conversations"
  ON conversations FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Allow public update on conversations"
  ON conversations FOR UPDATE
  TO anon
  USING (true);

CREATE POLICY "Allow public insert on messages"
  ON messages FOR INSERT
  TO anon
  WITH CHECK (true);

CREATE POLICY "Allow public select on messages"
  ON messages FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Allow public insert on cases"
  ON cases FOR INSERT
  TO anon
  WITH CHECK (true);

CREATE POLICY "Allow public select on cases"
  ON cases FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Allow public update on cases"
  ON cases FOR UPDATE
  TO anon
  USING (true);

CREATE POLICY "Allow public insert on exceptions"
  ON exceptions FOR INSERT
  TO anon
  WITH CHECK (true);

CREATE POLICY "Allow public select on exceptions"
  ON exceptions FOR SELECT
  TO anon
  USING (true);