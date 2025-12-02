import { Injectable } from '@nestjs/common';
import { RiskSegment } from '../../../common/config/deposit.config';

export interface RiskFactors {
    tripsCompleted: number;
    cancellations: number;
    disputes: number;
    hasVerifiedID: boolean;
    hasPaymentMethod: boolean;
}

export interface RiskScore {
    riskSegment: RiskSegment;
    score: number;
}

/**
 * Risk Scoring Service
 *
 * This service implements a weighted scoring algorithm to compute user risk profiles.
 * The algorithm is designed to be simple, transparent, and easily extensible.
 *
 * Scoring Logic:
 * --------------
 * Base Score: 50 (neutral starting point)
 *
 * Positive Factors (increase score = lower risk):
 * - Completed trips: +1 point per trip (max +30)
 * - Verified ID: +15 points
 * - Payment method added: +10 points
 *
 * Negative Factors (decrease score = higher risk):
 * - Cancellations: -5 points per cancellation
 * - Disputes: -15 points per dispute
 *
 * Risk Segment Thresholds:
 * - Score >= 80: INSIGNIFICANT_RISK
 * - Score >= 60: LOW_RISK
 * - Score >= 40: MEDIUM_RISK
 * - Score < 40: HIGH_RISK
 *
 * Design Rationale:
 * -----------------
 * 1. Disputes are weighted heavily (-15) as they indicate serious issues
 * 2. Cancellations are moderately negative (-5) as they show unreliability
 * 3. Completed trips build trust incrementally (+1 each)
 * 4. ID verification (+15) is crucial for trust
 * 5. Payment method (+10) shows commitment
 *
 * Future Extensibility:
 * ---------------------
 * This scoring logic can be replaced with ML-based scoring by:
 * 1. Implementing a new scoring strategy class
 * 2. Using the Strategy Pattern to swap implementations
 * 3. Storing ML features in a separate feature store
 * 4. Versioning the scoring algorithm for A/B testing
 */
@Injectable()
export class RiskScoringService {
    // Scoring weights
    private readonly WEIGHTS = {
        TRIP_COMPLETED: 1,
        CANCELLATION: -5,
        DISPUTE: -15,
        VERIFIED_ID: 15,
        PAYMENT_METHOD: 10,
        MAX_TRIP_BONUS: 30,
    };

    // Risk thresholds
    private readonly THRESHOLDS = {
        INSIGNIFICANT_RISK: 80,
        LOW_RISK: 60,
        MEDIUM_RISK: 40,
    };

    /**
     * Computes the risk score for a user based on their activity factors.
     *
     * @param factors - User activity factors
     * @returns Risk segment and numerical score
     */
    computeRiskScore(factors: RiskFactors): RiskScore {
        // Start with neutral base score
        let score = 50;

        // Add points for completed trips (capped at max bonus)
        const tripBonus = Math.min(
            factors.tripsCompleted * this.WEIGHTS.TRIP_COMPLETED,
            this.WEIGHTS.MAX_TRIP_BONUS,
        );
        score += tripBonus;

        // Subtract points for cancellations
        score += factors.cancellations * this.WEIGHTS.CANCELLATION;

        // Subtract points for disputes (heavily weighted)
        score += factors.disputes * this.WEIGHTS.DISPUTE;

        // Add bonus for verified ID
        if (factors.hasVerifiedID) {
            score += this.WEIGHTS.VERIFIED_ID;
        }

        // Add bonus for payment method
        if (factors.hasPaymentMethod) {
            score += this.WEIGHTS.PAYMENT_METHOD;
        }

        // Clamp score to 0-100 range
        score = Math.max(0, Math.min(100, score));

        // Determine risk segment based on thresholds
        const riskSegment = this.determineRiskSegment(score);

        return {
            riskSegment,
            score,
        };
    }

    /**
     * Maps numerical score to risk segment category.
     *
     * @param score - Numerical score (0-100)
     * @returns Risk segment enum
     */
    private determineRiskSegment(score: number): RiskSegment {
        if (score >= this.THRESHOLDS.INSIGNIFICANT_RISK) {
            return RiskSegment.INSIGNIFICANT_RISK;
        } else if (score >= this.THRESHOLDS.LOW_RISK) {
            return RiskSegment.LOW_RISK;
        } else if (score >= this.THRESHOLDS.MEDIUM_RISK) {
            return RiskSegment.MEDIUM_RISK;
        } else {
            return RiskSegment.HIGH_RISK;
        }
    }

    /**
     * Validates if a risk score is stale and needs recomputation.
     *
     * @param evaluatedAt - Timestamp of last evaluation
     * @param maxAgeHours - Maximum age in hours (default: 24)
     * @returns True if score is stale
     */
    isScoreStale(evaluatedAt: Date, maxAgeHours: number = 24): boolean {
        const ageInHours =
            (Date.now() - evaluatedAt.getTime()) / (1000 * 60 * 60);
        return ageInHours > maxAgeHours;
    }
}
