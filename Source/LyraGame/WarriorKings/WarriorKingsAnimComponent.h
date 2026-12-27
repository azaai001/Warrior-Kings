// Plays the baked warrior animation with runtime skinning.

#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "WarriorKingsTypes.h"
#include "WarriorKingsAnimComponent.generated.h"

class UProceduralMeshComponent;
class USceneComponent;

UCLASS()
class LYRAGAME_API UWarriorKingsAnimComponent : public UActorComponent
{
	GENERATED_BODY()

public:
	UWarriorKingsAnimComponent();

	bool LoadWarrior(USceneComponent* Parent, const FVector& RelativeLocation);
	void SetLocomotion(float Speed);
	void SetEquippedWeapon(EWarriorKingsWeapon Weapon);
	void PlayAttack();
	void SetWarriorHidden(bool bHidden);
	void SetCeremonialHeld(bool bHeld);
	bool ConsumeRifleShot();
	bool ConsumeBowRelease();
	FVector GetHeadRelativeLocation() const { return HeadRelativeLocation; }
	FVector GetMuzzleWorldLocation() const;
	FVector GetArrowWorldLocation() const;
	bool IsLoaded() const { return bLoaded; }
	bool HasCeremonialEben() const { return EbenMesh != nullptr; }
	bool HasRangedWeapons() const { return RifleMesh != nullptr && BowMesh != nullptr; }
	EWarriorKingsWeapon GetEquippedWeapon() const { return EquippedWeapon; }

	virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

private:
	void ApplyPose();
	void ChooseClip();
	void RefreshBladeVisibility();
	UProceduralMeshComponent* CreatePart(USceneComponent* Parent, const FVector& RelativeLocation);

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> BodyMesh;

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> SwordMesh;

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> RifleMesh;

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> BowMesh;

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> ArrowMesh;

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> EbenMesh;

	UPROPERTY()
	TObjectPtr<USceneComponent> MeshParent;

	FVector MeshRelativeLocation = FVector::ZeroVector;
	FString CurrentClip = TEXT("Sword_Idle");
	float ClipTime = 0.0f;
	float Speed = 0.0f;
	float PlayRate = 1.0f;
	bool bAttacking = false;
	bool bLoaded = false;
	bool bCeremonialHeld = false;
	bool bWarriorHidden = false;
	bool bRifleShotPending = false;
	bool bBowReleasePending = false;
	bool bRifleShotArmed = false;
	bool bBowReleaseArmed = false;
	EWarriorKingsWeapon EquippedWeapon = EWarriorKingsWeapon::Ada;
	FVector HeadRelativeLocation = FVector(0.0f, 0.0f, 170.0f);
	FVector MuzzleRelativeLocation = FVector(40.0f, 20.0f, 140.0f);
	FVector ArrowRelativeLocation = FVector(20.0f, -20.0f, 140.0f);

	TArray<FVector> BodyPositions;
	TArray<FVector> BodyNormals;
	TArray<FVector2D> BodyUVs;
	TArray<FLinearColor> BodyColors;
	TArray<FVector> SwordPositions;
	TArray<FVector> SwordNormals;
	TArray<FVector2D> SwordUVs;
	TArray<FLinearColor> SwordColors;
	TArray<FVector> RiflePositions;
	TArray<FVector> RifleNormals;
	TArray<FVector2D> RifleUVs;
	TArray<FLinearColor> RifleColors;
	TArray<FVector> BowPositions;
	TArray<FVector> BowNormals;
	TArray<FVector2D> BowUVs;
	TArray<FLinearColor> BowColors;
	TArray<FVector> ArrowPositions;
	TArray<FVector> ArrowNormals;
	TArray<FVector2D> ArrowUVs;
	TArray<FLinearColor> ArrowColors;
	TArray<FVector> EbenPositions;
	TArray<FVector> EbenNormals;
	TArray<FVector2D> EbenUVs;
	TArray<FLinearColor> EbenColors;
};
