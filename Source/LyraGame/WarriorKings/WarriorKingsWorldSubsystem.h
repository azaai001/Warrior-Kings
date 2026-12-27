// Boots the Warrior-Kings title and the Benin City invasion slice.

#pragma once

#include "CoreMinimal.h"
#include "Subsystems/WorldSubsystem.h"
#include "WarriorKingsTypes.h"
#include "WarriorKingsWorldSubsystem.generated.h"

class AWarriorKingsAsoro;
class AWarriorKingsInvader;
class AWarriorKingsMaskPickup;
class SWidget;
class UWarriorKingsCity;

UCLASS()
class LYRAGAME_API UWarriorKingsWorldSubsystem : public UWorldSubsystem
{
	GENERATED_BODY()

public:
	virtual bool DoesSupportWorldType(const EWorldType::Type WorldType) const override;
	virtual void OnWorldBeginPlay(UWorld& InWorld) override;
	virtual void Deinitialize() override;

	void StartDefence();
	void RefuseTreaty();
	void NotifyInvaderDefeated(AWarriorKingsInvader* Invader);
	void NotifyAsoroDefeated();

	bool IsEnemyFirePaused() const;
	void PauseEnemyFire(float Seconds);
	EWarriorKingsPhase GetPhase() const { return Phase; }
	AWarriorKingsAsoro* GetAsoro() const { return Asoro; }

private:
	void TryBeginSlice();
	void ShowTitle();
	void ShowBriefing();
	void ShowTreaty();
	void BeginWaveOne();
	void BeginBetweenWaves();
	void BeginWaveTwo();
	void ShowEnding(bool bWon);
	void TickSlice();
	void RefreshHud();
	void RemoveOverlay();
	void SetUiInput(bool bUi);
	void SpawnMask(EWarriorKingsMask MaskKind, const FVector& Location);
	void SpawnWave(int32 Wave);
	int32 CountLivingInvaders() const;
	void HideHostWorld();
	FString BuildHudText() const;

	FString LastHudText;
	bool bEnterWasDown = false;
	bool bRestartWasDown = false;
	EWarriorKingsPhase Phase = EWarriorKingsPhase::Title;
	float PhaseTime = 0.0f;
	float FirePausedRemaining = 0.0f;
	bool bSliceStarted = false;
	bool bMasksSpawned = false;

	UPROPERTY()
	TObjectPtr<UWarriorKingsCity> City;

	UPROPERTY()
	TObjectPtr<AWarriorKingsAsoro> Asoro;

	UPROPERTY()
	TArray<TObjectPtr<AWarriorKingsInvader>> Invaders;

	UPROPERTY()
	TArray<TObjectPtr<AWarriorKingsMaskPickup>> Masks;

	TSharedPtr<SWidget> OverlayWidget;
	FTimerHandle StartTimer;
	FTimerHandle TickTimer;
	FVector CityOrigin = FVector(250000.0f, 0.0f, 0.0f);
};
