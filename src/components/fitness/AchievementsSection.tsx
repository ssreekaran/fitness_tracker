/**
 * AchievementsSection Component
 *
 * Always-visible list of the user's achievements on the Profile page.
 *
 * Achievements are defined in goalsService (DEFAULT_ACHIEVEMENTS) and
 * persisted in Firestore under userGoals/{uid}: each entry carries
 * isUnlocked, unlockedAt, points and rarity. They used to be visible only
 * inside the GoalsManager "View Achievements" modal, which on Profile is
 * hidden behind the "Customize Goals" toggle — so an earned achievement
 * (e.g. "Getting Started", awarded by a one-off toast on the first
 * workout) was never displayed again. This section reads the same data
 * and shows it inline, locked and unlocked alike.
 */
import React from "react";
import { Card, Typography, Space, Row, Col, Tag } from "antd";
import { TrophyOutlined, StarOutlined } from "@ant-design/icons";
import type { Achievement } from "../../services/goalsService";
import "./AchievementsSection.css";

const { Text } = Typography;

interface AchievementsSectionProps {
  achievements: Achievement[];
  totalPoints: number;
  level: number;
  loading?: boolean;
}

const rarityColor = (rarity: Achievement["rarity"]): string => {
  switch (rarity) {
    case "common":
      return "default";
    case "rare":
      return "blue";
    case "epic":
      return "purple";
    case "legendary":
      return "gold";
    default:
      return "default";
  }
};

const AchievementsSection: React.FC<AchievementsSectionProps> = ({
  achievements,
  totalPoints,
  level,
  loading = false,
}) => {
  const unlockedCount = achievements.filter((a) => a.isUnlocked).length;

  return (
    <Card
      className="profile-card achievements-section"
      title={
        <Space>
          <TrophyOutlined />
          <span>Achievements</span>
        </Space>
      }
      extra={
        <Space size="large">
          <Text type="secondary">
            <StarOutlined style={{ color: "#faad14" }} /> Level {level} ·{" "}
            {totalPoints} points
          </Text>
          <Text strong>
            {unlockedCount}/{achievements.length} unlocked
          </Text>
        </Space>
      }
      loading={loading}
    >
      {achievements.length === 0 ? (
        <Text type="secondary">
          No achievements yet — log your first workout to get started.
        </Text>
      ) : (
        <Row gutter={[16, 16]}>
          {achievements.map((achievement) => (
            <Col xs={24} md={12} key={achievement.id}>
              <Card
                size="small"
                className={
                  achievement.isUnlocked
                    ? "achievement-card unlocked"
                    : "achievement-card locked"
                }
              >
                <div className="achievement-card-content">
                  <div className="achievement-card-icon">
                    {achievement.icon}
                  </div>
                  <div className="achievement-card-details">
                    <div className="achievement-card-name">
                      {achievement.name}
                    </div>
                    <div className="achievement-card-description">
                      {achievement.description}
                    </div>
                    <div className="achievement-card-tags">
                      <Tag
                        color={
                          achievement.isUnlocked ? "green" : "default"
                        }
                      >
                        {achievement.isUnlocked ? "Unlocked" : "Locked"} ·{" "}
                        {achievement.points} points
                      </Tag>
                      <Tag color={rarityColor(achievement.rarity)}>
                        {achievement.rarity}
                      </Tag>
                      {achievement.isUnlocked && achievement.unlockedAt && (
                        <Text
                          type="secondary"
                          className="achievement-card-unlocked-at"
                        >
                          Unlocked:{" "}
                          {achievement.unlockedAt.toLocaleDateString()}
                        </Text>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            </Col>
          ))}
        </Row>
      )}
    </Card>
  );
};

export default AchievementsSection;
