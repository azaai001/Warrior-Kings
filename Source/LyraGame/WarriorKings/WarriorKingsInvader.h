// British soldiers and the second-wave cannon.

#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "WarriorKingsInvader.generated.h"

class AWarriorKingsAsoro;
class UStaticMeshComponent;
class UWarriorKingsWorldSubsystem;

UCLASS()
class LYRAGAME_API AWarriorKingsInvader : public AActor
{
	GENERATED_BODY()

public:
	AWarriorKingsInvader();

	void Configure(AWarriorKingsAsoro* InTarget, int32 InWave, bool bInCannon);
	bool IsDefeated() const { return Health <= 0.0f; }
	void ReceiveBladeHit(float Damage);
	bool IsCannon() const { return bCannon; }

	virtual void Tick(float DeltaSeconds) override;

private:
	void BuildPlaceholderBody();
	void MoveTowardTarget(float DeltaSeconds);
	void TryFire();
	bool FireIsPaused() const;
	UWarriorKingsWorldSubsystem* GetSlice() const;

	UPROPERTY(VisibleAnywhere)
	TObjectPtr<UStaticMeshComponent> BodyMesh;

	UPROPERTY(VisibleAnywhere)
	TObjectPtr<UStaticMeshComponent> HeadMesh;

	UPROPERTY(VisibleAnywhere)
	TObjectPtr<UStaticMeshComponent> WeaponMesh;

	UPROPERTY()
	TObjectPtr<AWarriorKingsAsoro> Target;

	float Health = 35.0f;
	float FireCooldown = 0.0f;
	float MoveSpeed = 180.0f;
	float ShotDamage = 6.0f;
	float HitChance = 0.35f;
	float PreferredRange = 1400.0f;
	int32 Wave = 1;
	bool bCannon = false;
	bool bConfigured = false;
};
