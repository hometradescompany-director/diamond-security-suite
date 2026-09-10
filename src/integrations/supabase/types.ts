export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      advisory_retrievals: {
        Row: {
          ecosystem: string | null
          id: string
          outcome: string
          package_name: string | null
          package_version: string | null
          request_url: string
          response_hash: string | null
          retrieved_at: string
          source: string
          unavailability_kind: string | null
        }
        Insert: {
          ecosystem?: string | null
          id?: string
          outcome: string
          package_name?: string | null
          package_version?: string | null
          request_url: string
          response_hash?: string | null
          retrieved_at?: string
          source: string
          unavailability_kind?: string | null
        }
        Update: {
          ecosystem?: string | null
          id?: string
          outcome?: string
          package_name?: string | null
          package_version?: string | null
          request_url?: string
          response_hash?: string | null
          retrieved_at?: string
          source?: string
          unavailability_kind?: string | null
        }
        Relationships: []
      }
      audit_events: {
        Row: {
          actor_user_id: string | null
          decision: string
          detail: Json
          event_kind: string
          id: string
          occurred_at: string
          subject: string
        }
        Insert: {
          actor_user_id?: string | null
          decision: string
          detail?: Json
          event_kind: string
          id?: string
          occurred_at?: string
          subject: string
        }
        Update: {
          actor_user_id?: string | null
          decision?: string
          detail?: Json
          event_kind?: string
          id?: string
          occurred_at?: string
          subject?: string
        }
        Relationships: []
      }
      authorisation_decisions: {
        Row: {
          actor_user_id: string
          decided_at: string
          decision: Database["public"]["Enums"]["authorisation_decision_kind"]
          evidence: string
          id: string
          receipt_id: string
          target_id: string
        }
        Insert: {
          actor_user_id: string
          decided_at?: string
          decision: Database["public"]["Enums"]["authorisation_decision_kind"]
          evidence: string
          id?: string
          receipt_id: string
          target_id: string
        }
        Update: {
          actor_user_id?: string
          decided_at?: string
          decision?: Database["public"]["Enums"]["authorisation_decision_kind"]
          evidence?: string
          id?: string
          receipt_id?: string
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "authorisation_decisions_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "authorised_targets"
            referencedColumns: ["id"]
          },
        ]
      }
      authorised_targets: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          authorisation_evidence: string
          claimed_by: string
          created_at: string
          environment: Database["public"]["Enums"]["target_environment"]
          exact_identifier: string
          expires_at: string
          id: string
          kind: Database["public"]["Enums"]["target_kind"]
          label: string
          permitted_operations: string[]
          prohibited_operations: string[]
          provenance: string
          rate_limit_per_hour: number
          responsible_party: string
          revoked_at: string | null
          starts_at: string
          status: Database["public"]["Enums"]["target_status"]
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          authorisation_evidence: string
          claimed_by: string
          created_at?: string
          environment?: Database["public"]["Enums"]["target_environment"]
          exact_identifier: string
          expires_at: string
          id?: string
          kind: Database["public"]["Enums"]["target_kind"]
          label: string
          permitted_operations?: string[]
          prohibited_operations?: string[]
          provenance: string
          rate_limit_per_hour?: number
          responsible_party: string
          revoked_at?: string | null
          starts_at: string
          status?: Database["public"]["Enums"]["target_status"]
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          authorisation_evidence?: string
          claimed_by?: string
          created_at?: string
          environment?: Database["public"]["Enums"]["target_environment"]
          exact_identifier?: string
          expires_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["target_kind"]
          label?: string
          permitted_operations?: string[]
          prohibited_operations?: string[]
          provenance?: string
          rate_limit_per_hour?: number
          responsible_party?: string
          revoked_at?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["target_status"]
        }
        Relationships: []
      }
      authority_policy: {
        Row: {
          id: string
          recorded_at: string
          recorded_reason: string
          single_owner_bootstrap: boolean
        }
        Insert: {
          id: string
          recorded_at?: string
          recorded_reason: string
          single_owner_bootstrap?: boolean
        }
        Update: {
          id?: string
          recorded_at?: string
          recorded_reason?: string
          single_owner_bootstrap?: boolean
        }
        Relationships: []
      }
      broker_invocations: {
        Row: {
          actor_user_id: string
          duration_ms: number
          id: string
          invoked_at: string
          operation_id: string
          outcome: string
          output_bytes: number
          parameters: Json
          refusal_reason: string | null
          target_id: string | null
        }
        Insert: {
          actor_user_id: string
          duration_ms?: number
          id?: string
          invoked_at?: string
          operation_id: string
          outcome: string
          output_bytes?: number
          parameters?: Json
          refusal_reason?: string | null
          target_id?: string | null
        }
        Update: {
          actor_user_id?: string
          duration_ms?: number
          id?: string
          invoked_at?: string
          operation_id?: string
          outcome?: string
          output_bytes?: number
          parameters?: Json
          refusal_reason?: string | null
          target_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "broker_invocations_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "authorised_targets"
            referencedColumns: ["id"]
          },
        ]
      }
      capability_tiers: {
        Row: {
          description: string
          id: string
          label: string
          side: string
          tier_key: string
          tier_rank: number
        }
        Insert: {
          description: string
          id?: string
          label: string
          side: string
          tier_key: string
          tier_rank: number
        }
        Update: {
          description?: string
          id?: string
          label?: string
          side?: string
          tier_key?: string
          tier_rank?: number
        }
        Relationships: []
      }
      daily_intelligence_runs: {
        Row: {
          advisories_retrieved: number
          completed_at: string | null
          dependencies_observed: number
          failure_reason: string | null
          findings_created: number
          id: string
          run_kind: string
          started_at: string
          started_by: string | null
          state: string
          targets_considered: number
        }
        Insert: {
          advisories_retrieved?: number
          completed_at?: string | null
          dependencies_observed?: number
          failure_reason?: string | null
          findings_created?: number
          id?: string
          run_kind?: string
          started_at?: string
          started_by?: string | null
          state?: string
          targets_considered?: number
        }
        Update: {
          advisories_retrieved?: number
          completed_at?: string | null
          dependencies_observed?: number
          failure_reason?: string | null
          findings_created?: number
          id?: string
          run_kind?: string
          started_at?: string
          started_by?: string | null
          state?: string
          targets_considered?: number
        }
        Relationships: []
      }
      dependency_observations: {
        Row: {
          ecosystem: string
          id: string
          manifest_path: string
          observed_at: string
          package_name: string
          package_version: string
          target_id: string | null
        }
        Insert: {
          ecosystem: string
          id?: string
          manifest_path: string
          observed_at?: string
          package_name: string
          package_version: string
          target_id?: string | null
        }
        Update: {
          ecosystem?: string
          id?: string
          manifest_path?: string
          observed_at?: string
          package_name?: string
          package_version?: string
          target_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dependency_observations_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "authorised_targets"
            referencedColumns: ["id"]
          },
        ]
      }
      evidence_records: {
        Row: {
          content_hash: string | null
          detail: Json
          evidence_kind: string
          finding_id: string | null
          id: string
          retrieved_at: string
          source: string
        }
        Insert: {
          content_hash?: string | null
          detail?: Json
          evidence_kind: string
          finding_id?: string | null
          id?: string
          retrieved_at?: string
          source: string
        }
        Update: {
          content_hash?: string | null
          detail?: Json
          evidence_kind?: string
          finding_id?: string | null
          id?: string
          retrieved_at?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "evidence_records_finding_id_fkey"
            columns: ["finding_id"]
            isOneToOne: false
            referencedRelation: "security_findings"
            referencedColumns: ["id"]
          },
        ]
      }
      provenance_records: {
        Row: {
          absence_kind: string | null
          content_hash: string | null
          current_standing: string
          id: string
          original_standing: string
          recorded_at: string
          source_commit: string | null
          source_paths: string[]
          source_project: string
          subject_id: string
          supersedes: string | null
          transformation_notes: string
        }
        Insert: {
          absence_kind?: string | null
          content_hash?: string | null
          current_standing: string
          id?: string
          original_standing: string
          recorded_at?: string
          source_commit?: string | null
          source_paths?: string[]
          source_project: string
          subject_id: string
          supersedes?: string | null
          transformation_notes?: string
        }
        Update: {
          absence_kind?: string | null
          content_hash?: string | null
          current_standing?: string
          id?: string
          original_standing?: string
          recorded_at?: string
          source_commit?: string | null
          source_paths?: string[]
          source_project?: string
          subject_id?: string
          supersedes?: string | null
          transformation_notes?: string
        }
        Relationships: []
      }
      receipts: {
        Row: {
          content_hash: string | null
          detail: Json
          id: string
          issued_at: string
          issued_by: string | null
          outcome: string
          receipt_kind: string
          receipt_ref: string
          subject: string
        }
        Insert: {
          content_hash?: string | null
          detail?: Json
          id?: string
          issued_at?: string
          issued_by?: string | null
          outcome: string
          receipt_kind: string
          receipt_ref: string
          subject: string
        }
        Update: {
          content_hash?: string | null
          detail?: Json
          id?: string
          issued_at?: string
          issued_by?: string | null
          outcome?: string
          receipt_kind?: string
          receipt_ref?: string
          subject?: string
        }
        Relationships: []
      }
      security_findings: {
        Row: {
          confidence: number
          contradiction: string | null
          created_at: string
          created_by: string
          id: string
          observation: string
          provenance: string
          remediation: string
          remediation_state: string
          severity: string
          standing: string
          target_id: string | null
          title: string
          updated_at: string
        }
        Insert: {
          confidence?: number
          contradiction?: string | null
          created_at?: string
          created_by: string
          id?: string
          observation: string
          provenance: string
          remediation?: string
          remediation_state?: string
          severity?: string
          standing?: string
          target_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          confidence?: number
          contradiction?: string | null
          created_at?: string
          created_by?: string
          id?: string
          observation?: string
          provenance?: string
          remediation?: string
          remediation_state?: string
          severity?: string
          standing?: string
          target_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "security_findings_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "authorised_targets"
            referencedColumns: ["id"]
          },
        ]
      }
      shield_controls: {
        Row: {
          control_key: string
          description: string
          evaluation_state: string
          evidence: string
          id: string
          label: string
          regression_state: string
          release_eligible: boolean
          tier_rank: number
          updated_at: string
        }
        Insert: {
          control_key: string
          description: string
          evaluation_state?: string
          evidence?: string
          id?: string
          label: string
          regression_state?: string
          release_eligible?: boolean
          tier_rank?: number
          updated_at?: string
        }
        Update: {
          control_key?: string
          description?: string
          evaluation_state?: string
          evidence?: string
          id?: string
          label?: string
          regression_state?: string
          release_eligible?: boolean
          tier_rank?: number
          updated_at?: string
        }
        Relationships: []
      }
      simulation_environments: {
        Row: {
          cleanup_verified: boolean
          created_at: string
          descriptor: string
          destroyed_at: string | null
          disposable: boolean
          id: string
          proposal_id: string | null
        }
        Insert: {
          cleanup_verified?: boolean
          created_at?: string
          descriptor: string
          destroyed_at?: string | null
          disposable?: boolean
          id?: string
          proposal_id?: string | null
        }
        Update: {
          cleanup_verified?: boolean
          created_at?: string
          descriptor?: string
          destroyed_at?: string | null
          disposable?: boolean
          id?: string
          proposal_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "simulation_environments_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "simulation_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      simulation_proposals: {
        Row: {
          approval_state: string
          confidence: number
          containment_requirements: string[]
          created_at: string
          execution_state: string
          expected_shield_control: string
          fixture_kind: string
          hypothesis: string
          id: string
          proposed_by: string
          quarantine_reason: string | null
          severity: string
          simulated_technique: string
          source_references: string[]
          sword_tier_rank: number
          target_model: string
        }
        Insert: {
          approval_state?: string
          confidence?: number
          containment_requirements?: string[]
          created_at?: string
          execution_state?: string
          expected_shield_control: string
          fixture_kind: string
          hypothesis: string
          id?: string
          proposed_by: string
          quarantine_reason?: string | null
          severity?: string
          simulated_technique: string
          source_references?: string[]
          sword_tier_rank?: number
          target_model: string
        }
        Update: {
          approval_state?: string
          confidence?: number
          containment_requirements?: string[]
          created_at?: string
          execution_state?: string
          expected_shield_control?: string
          fixture_kind?: string
          hypothesis?: string
          id?: string
          proposed_by?: string
          quarantine_reason?: string | null
          severity?: string
          simulated_technique?: string
          source_references?: string[]
          sword_tier_rank?: number
          target_model?: string
        }
        Relationships: []
      }
      sword_artifacts: {
        Row: {
          created_at: string
          deployable: boolean
          id: string
          proposal_id: string | null
          representation: string
          retained: boolean
          summary: string
          tier_rank: number
        }
        Insert: {
          created_at?: string
          deployable?: boolean
          id?: string
          proposal_id?: string | null
          representation: string
          retained?: boolean
          summary: string
          tier_rank?: number
        }
        Update: {
          created_at?: string
          deployable?: boolean
          id?: string
          proposal_id?: string | null
          representation?: string
          retained?: boolean
          summary?: string
          tier_rank?: number
        }
        Relationships: [
          {
            foreignKeyName: "sword_artifacts_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "simulation_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      tier_comparisons: {
        Row: {
          accepted_shield_rank: number
          decided_at: string
          id: string
          proposal_id: string | null
          reason: string
          strongest_sword_rank: number
          verdict: string
        }
        Insert: {
          accepted_shield_rank: number
          decided_at?: string
          id?: string
          proposal_id?: string | null
          reason: string
          strongest_sword_rank: number
          verdict: string
        }
        Update: {
          accepted_shield_rank?: number
          decided_at?: string
          id?: string
          proposal_id?: string | null
          reason?: string
          strongest_sword_rank?: number
          verdict?: string
        }
        Relationships: [
          {
            foreignKeyName: "tier_comparisons_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "simulation_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      typed_absences: {
        Row: {
          absence_kind: string
          id: string
          note: string
          recorded_at: string
          subject: string
        }
        Insert: {
          absence_kind: string
          id?: string
          note: string
          recorded_at?: string
          subject: string
        }
        Update: {
          absence_kind?: string
          id?: string
          note?: string
          recorded_at?: string
          subject?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          granted_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          granted_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          granted_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vulnerability_observations: {
        Row: {
          advisory_id: string
          affected_version: string
          ecosystem: string
          fixed_version: string | null
          id: string
          observed_at: string
          package_name: string
          references_json: Json
          retrieval_id: string | null
          severity: string
          summary: string
        }
        Insert: {
          advisory_id: string
          affected_version: string
          ecosystem: string
          fixed_version?: string | null
          id?: string
          observed_at?: string
          package_name: string
          references_json?: Json
          retrieval_id?: string | null
          severity?: string
          summary: string
        }
        Update: {
          advisory_id?: string
          affected_version?: string
          ecosystem?: string
          fixed_version?: string | null
          id?: string
          observed_at?: string
          package_name?: string
          references_json?: Json
          retrieval_id?: string | null
          severity?: string
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "vulnerability_observations_retrieval_id_fkey"
            columns: ["retrieval_id"]
            isOneToOne: false
            referencedRelation: "advisory_retrievals"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_approve: { Args: { _user_id: string }; Returns: boolean }
      claim_initial_owner: { Args: never; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "owner" | "security_approver" | "operator" | "auditor"
      authorisation_decision_kind:
        | "claimed"
        | "approved"
        | "rejected"
        | "expired"
        | "revoked"
        | "contradiction_recorded"
      target_environment:
        | "local"
        | "synthetic"
        | "development"
        | "staging"
        | "production"
        | "unknown"
      target_kind:
        | "repository"
        | "package"
        | "service"
        | "hostname"
        | "local_environment"
        | "network_range"
        | "account"
      target_status:
        | "unknown"
        | "claimed"
        | "pending"
        | "accepted"
        | "expired"
        | "revoked"
        | "contradictory"
        | "provenance_lost"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["owner", "security_approver", "operator", "auditor"],
      authorisation_decision_kind: [
        "claimed",
        "approved",
        "rejected",
        "expired",
        "revoked",
        "contradiction_recorded",
      ],
      target_environment: [
        "local",
        "synthetic",
        "development",
        "staging",
        "production",
        "unknown",
      ],
      target_kind: [
        "repository",
        "package",
        "service",
        "hostname",
        "local_environment",
        "network_range",
        "account",
      ],
      target_status: [
        "unknown",
        "claimed",
        "pending",
        "accepted",
        "expired",
        "revoked",
        "contradictory",
        "provenance_lost",
      ],
    },
  },
} as const
